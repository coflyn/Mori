import Foundation

// args: url, output folder, files, retry seconds, cancel after seconds (0 = never)
let args = CommandLine.arguments
let count = Int(args[3])!
let cancelAfter = Double(args[5])!
let group = DispatchGroup()
var results: [[String: Any]] = []
var downloads: [ChunkedDownloader] = []

for i in 0..<count {
    group.enter()
    let download = ChunkedDownloader(
        url: URL(string: args[1])!, headers: ["X-Test": "1"], file: URL(fileURLWithPath: "\(args[2])/\(i)"),
        chunkSize: 100_000, retryWindow: Double(args[4])!, progress: { _, _, _ in }
    ) { error, bytes in
        results.append(["error": error ?? "", "bytes": bytes])
        group.leave()
    }
    downloads.append(download)
    download.start()
}
if cancelAfter > 0 {
    DispatchQueue.global().asyncAfter(deadline: .now() + cancelAfter) { downloads.forEach { $0.cancel() } }
}
group.wait()
ChunkedDownloader.queue.sync {
    let report: [String: Any] = ["results": results, "open": ChunkedDownloader.openConnections]
    print(String(data: try! JSONSerialization.data(withJSONObject: report), encoding: .utf8)!)
}
