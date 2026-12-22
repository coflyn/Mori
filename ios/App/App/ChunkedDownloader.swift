import Foundation

/// Downloads one file as parallel byte ranges and retries only the missing bytes.
final class ChunkedDownloader {
    /// total is -1 when the server does not say
    typealias Progress = (_ done: Int64, _ total: Int64, _ resumable: Bool) -> Void
    typealias Completion = (_ error: String?, _ bytes: Int64) -> Void

    private static let connections = 3
    private static let maxTries = 3
    private static let idleTimeout: TimeInterval = 60
    static let maxTotalConnections = 8
    private(set) static var openConnections = 0
    static let queue = DispatchQueue(label: "com.mori.downloader.chunks")

    private enum Mode { case probing, whole, chunks }

    private struct Chunk {
        var next: Int64
        let end: Int64
    }

    private let headers: [String: String]
    private let file: URL
    private let chunkSize: Int64
    private let retryWindow: TimeInterval
    private let progress: Progress
    private let completion: Completion

    private var url: URL
    private var handle: FileHandle?
    private var lastSave = Date.distantPast
    private var mode = Mode.probing
    private var pending: [Chunk] = []
    private var workers: [Worker] = []
    private var parallelRefused = false
    private var tries = 0
    private var total: Int64 = -1
    private var done: Int64 = 0
    private var failingSince: Date?
    private var lastReport = Date.distantPast
    private var finished = false

    init(url: URL, headers: [String: String], file: URL, chunkSize: Int64 = 10 * 1024 * 1024,
         retryWindow: TimeInterval = 120, progress: @escaping Progress, completion: @escaping Completion) {
        self.url = url
        self.headers = headers
        self.file = file
        self.chunkSize = chunkSize
        self.retryWindow = retryWindow
        self.progress = progress
        self.completion = completion
    }

    func start() {
        Self.queue.async {
            Self.openConnections += 1
            let resumed = self.loadState()
            if !resumed {
                try? FileManager.default.removeItem(at: self.state)
                FileManager.default.createFile(atPath: self.file.path, contents: nil)
            }
            guard let handle = try? FileHandle(forWritingTo: self.file) else { return self.finish("Could not write file") }
            self.handle = handle
            let worker = Worker(self)
            self.workers = [worker]
            if resumed {
                if self.pending.isEmpty { return self.finish(nil) }
                worker.chunk = self.pending.removeFirst()
                self.addWorkers()
            }
            self.send(worker)
        }
    }

    func cancel() {
        Self.queue.async { self.finish("Cancelled") }
    }

    /// iOS freezes the app in the background, and that time must not count as a lost connection.
    func appBecameActive() {
        Self.queue.async { self.failingSince = nil }
    }

    /// Lists the missing ranges. A later download to the same file continues there.
    private var state: URL { URL(fileURLWithPath: file.path + ".part") }

    private func loadState() -> Bool {
        guard let text = try? String(contentsOf: state, encoding: .utf8),
              let length = (try? FileManager.default.attributesOfItem(atPath: file.path))?[.size] as? Int64 else { return false }
        let lines = text.components(separatedBy: "\n")
        guard let size = Int64(lines[0]), size > 0 else { return false }
        var chunks: [Chunk] = []
        for line in lines.dropFirst() {
            let parts = line.split(separator: "-").compactMap { Int64($0) }
            guard parts.count == 2, parts[0] < parts[1], parts[1] <= size else { return false }
            chunks.append(Chunk(next: parts[0], end: parts[1]))
        }
        let missing = chunks.reduce(0) { $0 + $1.end - $1.next }
        guard length >= size - missing else { return false }
        mode = .chunks
        total = size
        done = size - missing
        pending = chunks
        return true
    }

    private func saveState() {
        lastSave = Date()
        let chunks = (workers.map { $0.chunk } + pending).filter { $0.next < $0.end }
        let text = (["\(total)"] + chunks.map { "\($0.next)-\($0.end)" }).joined(separator: "\n")
        // The data must reach the disk before the state that says it is there
        try? handle?.synchronize()
        try? text.write(to: state, atomically: true, encoding: .utf8)
    }

    private func send(_ worker: Worker) {
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: Self.idleTimeout)
        for (name, value) in headers { request.setValue(value, forHTTPHeaderField: name) }
        request.setValue("identity", forHTTPHeaderField: "Accept-Encoding")
        switch mode {
        case .probing: request.setValue("bytes=0-\(chunkSize - 1)", forHTTPHeaderField: "Range")
        case .chunks: request.setValue("bytes=\(worker.chunk.next)-\(worker.chunk.end - 1)", forHTTPHeaderField: "Range")
        case .whole: worker.chunk = Chunk(next: 0, end: .max)
        }
        worker.run(request, sendCookieHeader: headers.keys.contains { $0.lowercased() == "cookie" })
    }

    private func received(_ response: HTTPURLResponse, on worker: Worker) -> Bool {
        let range = Self.contentRange(response)
        switch mode {
        case .probing:
            tries = 0
            if response.statusCode == 206, let range = range, range.start == 0 {
                mode = .chunks
                url = response.url ?? url
                total = range.total
                pending = stride(from: 0, to: total, by: Int64.Stride(chunkSize)).map {
                    Chunk(next: $0, end: min($0 + chunkSize, total))
                }
                worker.chunk = pending.removeFirst()
                addWorkers()
                return true
            }
            mode = .whole
            if response.statusCode == 200 {
                worker.chunk = Chunk(next: 0, end: .max)
                total = response.expectedContentLength
                return true
            }
            // Some servers reject a Range request but serve the plain one
            send(worker)
            return false
        case .whole:
            guard (200..<300).contains(response.statusCode) else {
                worker.stop()
                retryOrFail(worker, "HTTP \(response.statusCode)", code: response.statusCode)
                return false
            }
            done = 0
            total = response.expectedContentLength
            try? handle?.truncate(atOffset: 0)
            return true
        case .chunks:
            guard response.statusCode == 206 else {
                worker.stop()
                refused(worker, code: response.statusCode)
                return false
            }
            guard let range = range, range.start == worker.chunk.next, range.total == total else {
                finish("File changed on the server")
                return false
            }
            return true
        }
    }

    private func received(_ data: Data, on worker: Worker) {
        let wanted = data.prefix(Int(min(Int64(data.count), worker.chunk.end - worker.chunk.next)))
        do {
            try handle?.seek(toOffset: UInt64(worker.chunk.next))
            try handle?.write(contentsOf: wanted)
        } catch {
            return finish("Could not write file: \(error.localizedDescription)")
        }
        worker.chunk.next += Int64(wanted.count)
        worker.errors = 0
        failingSince = nil
        done += Int64(wanted.count)
        let now = Date()
        if mode == .chunks, now.timeIntervalSince(lastSave) >= 2 { saveState() }
        if now.timeIntervalSince(lastReport) >= 0.25 {
            lastReport = now
            progress(done, total, mode == .chunks)
        }
    }

    private func completed(_ worker: Worker, error: Error?) {
        switch mode {
        case .probing:
            retryOrFail(worker, error?.localizedDescription ?? "Empty response")
        case .whole:
            // URLSession can report a cut-off body as a success
            if error == nil, done > 0, total <= 0 || done >= total { return finish(nil) }
            retryOrFail(worker, error?.localizedDescription ?? "Incomplete file")
        case .chunks:
            if worker.chunk.next == worker.chunk.end { return advance(worker) }
            let since = failingSince ?? Date()
            failingSince = since
            if Date().timeIntervalSince(since) >= retryWindow { return finish("Network connection lost") }
            retry(worker)
        }
    }

    private func retryOrFail(_ worker: Worker, _ message: String, code: Int = 0) {
        tries += 1
        let permanent = (400..<500).contains(code) && code != 408 && code != 429
        if permanent || retryWindow == 0 || tries >= Self.maxTries { return finish(message) }
        retry(worker)
    }

    private func refused(_ worker: Worker, code: Int) {
        // The server may refuse parallel connections: leave the range to the others
        if workers.count > 1 {
            parallelRefused = true
            pending.insert(worker.chunk, at: 0)
            return leave(worker)
        }
        if retryWindow == 0 || worker.errors + 1 >= Self.maxTries { return finish("HTTP \(code)") }
        retry(worker)
    }

    private func retry(_ worker: Worker) {
        let delay = Double(1 << min(worker.errors, 3))
        worker.errors += 1
        Self.queue.asyncAfter(deadline: .now() + delay) {
            if !self.finished { self.send(worker) }
        }
    }

    private func advance(_ worker: Worker) {
        let overLimit = workers.count > 1 && Self.openConnections > Self.maxTotalConnections
        if overLimit || pending.isEmpty { return leave(worker) }
        worker.chunk = pending.removeFirst()
        addWorkers()
        send(worker)
    }

    private func addWorkers() {
        while !parallelRefused, workers.count < Self.connections, !pending.isEmpty,
              Self.openConnections < Self.maxTotalConnections {
            let worker = Worker(self)
            worker.chunk = pending.removeFirst()
            workers.append(worker)
            Self.openConnections += 1
            send(worker)
        }
    }

    private func leave(_ worker: Worker) {
        if workers.count == 1 { return finish(done == total ? nil : "Incomplete file") }
        worker.close()
        workers.removeAll { $0 === worker }
        Self.openConnections -= 1
    }

    private func finish(_ error: String?) {
        guard !finished else { return }
        finished = true
        if mode == .chunks { saveState() }
        Self.openConnections -= max(workers.count, 1)
        workers.forEach { $0.close() }
        workers = []
        try? handle?.close()
        completion(error, done)
    }

    private static func contentRange(_ response: HTTPURLResponse) -> (start: Int64, total: Int64)? {
        guard let parts = response.value(forHTTPHeaderField: "Content-Range")?
            .split(whereSeparator: { " -/".contains($0) }), parts.count == 4, parts[0] == "bytes",
            let start = Int64(parts[1]), let total = Int64(parts[3]), total > 0 else { return nil }
        return (start, total)
    }

    /// One session each, or HTTP/2 would put every range on a single connection.
    private final class Worker: NSObject, URLSessionDataDelegate {
        var chunk = Chunk(next: 0, end: .max)
        var errors = 0
        private let owner: ChunkedDownloader
        private var session: URLSession?
        private var task: URLSessionDataTask?

        init(_ owner: ChunkedDownloader) {
            self.owner = owner
        }

        func run(_ request: URLRequest, sendCookieHeader: Bool) {
            if session == nil {
                let config = URLSessionConfiguration.default
                config.urlCache = nil
                // The cookie storage would overwrite an explicit Cookie header
                if sendCookieHeader { config.httpShouldSetCookies = false }
                let callbacks = OperationQueue()
                callbacks.underlyingQueue = ChunkedDownloader.queue
                callbacks.maxConcurrentOperationCount = 1
                session = URLSession(configuration: config, delegate: self, delegateQueue: callbacks)
            }
            task = session?.dataTask(with: request)
            task?.resume()
        }

        func stop() {
            task?.cancel()
            task = nil
        }

        func close() {
            task = nil
            session?.invalidateAndCancel()
            session = nil
        }

        func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                        completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
            guard dataTask === task, let http = response as? HTTPURLResponse else { return completionHandler(.cancel) }
            completionHandler(owner.received(http, on: self) ? .allow : .cancel)
        }

        func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
            if dataTask === task { owner.received(data, on: self) }
        }

        func urlSession(_ session: URLSession, task finishedTask: URLSessionTask, didCompleteWithError error: Error?) {
            if finishedTask === task { owner.completed(self, error: error) }
        }
    }
}
