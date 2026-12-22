import UIKit
import WebKit
import Capacitor
import Photos

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        DispatchQueue.main.async { [weak self] in
            if let bridgeVC = self?.window?.rootViewController as? CAPBridgeViewController {
                MoriBridgeManager.shared.attach(to: bridgeVC)
            }
        }
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {}
    func applicationDidEnterBackground(_ application: UIApplication) {}
    func applicationWillEnterForeground(_ application: UIApplication) {}
    func applicationDidBecomeActive(_ application: UIApplication) {}
    func applicationWillTerminate(_ application: UIApplication) {}

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }
}

// MARK: - Mori Native Bridge Manager
final class MoriBridgeManager: NSObject, WKScriptMessageHandler {
    static let shared = MoriBridgeManager()
    private weak var bridgeViewController: CAPBridgeViewController?
    private var hasAttached = false
    private var downloads: [String: ChunkedDownloader] = [:]

    func attach(to vc: CAPBridgeViewController) {
        self.bridgeViewController = vc
        _ = vc.view
        guard let webView = vc.webView else { return }
        guard !hasAttached else { return }
        hasAttached = true

        webView.configuration.userContentController.add(self, name: "moriNativeBridge")
        NotificationCenter.default.addObserver(self, selector: #selector(appBecameActive), name: UIApplication.didBecomeActiveNotification, object: nil)

        let bridgeScript = """
        (function() {
            window.MoriMainBridge = window.MoriMainBridge || {};
            window.MoriMainBridge.openSnifferBrowser = function(url) {
                if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.moriNativeBridge) {
                    window.webkit.messageHandlers.moriNativeBridge.postMessage({ action: 'openSnifferBrowser', url: String(url || '') });
                }
            };
            window.MoriMainBridge.saveToCameraRoll = function(path) {
                if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.moriNativeBridge) {
                    window.webkit.messageHandlers.moriNativeBridge.postMessage({ action: 'saveToCameraRoll', path: String(path || '') });
                }
            };
            window.MoriMainBridge.downloadInChunks = function(reqId, url, headersJson, fileUri, retry) {
                window.webkit.messageHandlers.moriNativeBridge.postMessage({ action: 'downloadInChunks', reqId: reqId, url: url, headers: JSON.parse(headersJson), fileUri: fileUri, retry: retry });
            };
            window.MoriMainBridge.cancelChunkedDownload = function(reqId) {
                window.webkit.messageHandlers.moriNativeBridge.postMessage({ action: 'cancelChunkedDownload', reqId: reqId });
            };
            // iOS has no media index to scan, so scanMediaFile is saveToCameraRoll gated by the "save to Photos" setting
            window.MoriMainBridge.scanMediaFile = function(path) {
                if (localStorage.getItem('mori_save_to_photos') !== 'false') window.MoriMainBridge.saveToCameraRoll(path);
            };
        })();
        """
        let userScript = WKUserScript(source: bridgeScript, injectionTime: .atDocumentStart, forMainFrameOnly: false)
        webView.configuration.userContentController.addUserScript(userScript)
        webView.evaluateJavaScript(bridgeScript, completionHandler: nil)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "moriNativeBridge",
              let dict = message.body as? [String: Any],
              let action = dict["action"] as? String else { return }

        if action == "openSnifferBrowser", let url = dict["url"] as? String {
            openSnifferBrowser(initialUrl: url)
        } else if action == "saveToCameraRoll", let path = dict["path"] as? String {
            saveToCameraRoll(rawPath: path)
        } else if action == "downloadInChunks", let reqId = dict["reqId"] as? String {
            downloadInChunks(reqId: reqId, options: dict)
        } else if action == "cancelChunkedDownload", let reqId = dict["reqId"] as? String {
            downloads[reqId]?.cancel()
        }
    }

    private func downloadInChunks(reqId: String, options: [String: Any]) {
        guard let url = (options["url"] as? String).flatMap(URL.init(string:)), url.scheme?.hasPrefix("http") == true,
              let file = (options["fileUri"] as? String).flatMap(URL.init(string:)), file.isFileURL else {
            return sendDownloadResult(reqId, ["error": "Invalid download request", "bytes": 0])
        }
        let download = ChunkedDownloader(
            url: url,
            headers: options["headers"] as? [String: String] ?? [:],
            file: file,
            retryWindow: options["retry"] as? Bool == true ? 120 : 0,
            progress: { [weak self] done, total, resumable in
                // reqId is made by nativeDownload.ts from letters, digits and underscores
                self?.evaluate("window.dispatchEvent(new CustomEvent('mori_chunk_progress',{detail:{id:'\(reqId)',bytes:\(done),total:\(total),resumable:\(resumable)}}))")
            },
            completion: { [weak self] error, bytes in
                self?.sendDownloadResult(reqId, error.map { ["error": $0, "bytes": bytes] } ?? ["ok": true])
            }
        )
        downloads[reqId] = download
        download.start()
    }

    private func sendDownloadResult(_ reqId: String, _ result: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: result), let json = String(data: data, encoding: .utf8) else { return }
        evaluate("(function(){var c=window.__moriNativeCallbacks||{},cb=c['\(reqId)'];delete c['\(reqId)'];if(cb)cb(JSON.stringify(\(json)));})()")
        DispatchQueue.main.async { self.downloads[reqId] = nil }
    }

    private func evaluate(_ js: String) {
        DispatchQueue.main.async { self.bridgeViewController?.webView?.evaluateJavaScript(js, completionHandler: nil) }
    }

    @objc private func appBecameActive() {
        downloads.values.forEach { $0.appBecameActive() }
    }

    private func saveToCameraRoll(rawPath: String) {
        guard let fileUrl = resolveFileURL(from: rawPath) else {
            print("[MoriBridge] saveToCameraRoll: file not found for path: \(rawPath)")
            return
        }

        let ext = fileUrl.pathExtension.lowercased()
        let isVideo = ["mp4", "mov", "m4v", "3gp"].contains(ext)
        let isPhoto = ["jpg", "jpeg", "png", "webp", "gif", "heic", "bmp"].contains(ext)

        guard isVideo || isPhoto else {
            print("[MoriBridge] saveToCameraRoll: skipping unsupported media extension: .\(ext)")
            return
        }

        func executeSave() {
            PHPhotoLibrary.shared().performChanges({
                if isVideo {
                    PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: fileUrl)
                } else {
                    PHAssetChangeRequest.creationRequestForAssetFromImage(atFileURL: fileUrl)
                }
            }) { success, error in
                if success {
                    print("[MoriBridge] Successfully saved \(fileUrl.lastPathComponent) to Camera Roll.")
                } else if let error = error {
                    print("[MoriBridge] Failed to save to Camera Roll: \(error.localizedDescription)")
                }
            }
        }

        if #available(iOS 14, *) {
            PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
                if status == .authorized || status == .limited {
                    executeSave()
                } else {
                    print("[MoriBridge] Photo library authorization denied/restricted: \(status.rawValue)")
                }
            }
        } else {
            PHPhotoLibrary.requestAuthorization { status in
                if status == .authorized {
                    executeSave()
                } else {
                    print("[MoriBridge] Photo library authorization denied: \(status.rawValue)")
                }
            }
        }
    }

    private func resolveFileURL(from rawPath: String) -> URL? {
        let trimmed = rawPath.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return nil }

        let fileManager = FileManager.default

        // 1. Direct file:// URL handling
        if trimmed.lowercased().hasPrefix("file://") {
            if let url = URL(string: trimmed), fileManager.fileExists(atPath: url.path) {
                return url
            }
            let stripped = trimmed.replacingOccurrences(of: "file://", with: "")
            let decoded = stripped.removingPercentEncoding ?? stripped
            if fileManager.fileExists(atPath: decoded) {
                return URL(fileURLWithPath: decoded)
            }
            if fileManager.fileExists(atPath: stripped) {
                return URL(fileURLWithPath: stripped)
            }
        }

        // 2. Direct absolute path handling
        let decoded = trimmed.removingPercentEncoding ?? trimmed
        if fileManager.fileExists(atPath: decoded) {
            return URL(fileURLWithPath: decoded)
        }
        if fileManager.fileExists(atPath: trimmed) {
            return URL(fileURLWithPath: trimmed)
        }

        // 3. Sandbox standard directories fallback
        let searchDirs: [FileManager.SearchPathDirectory] = [
            .documentDirectory,
            .cachesDirectory,
            .applicationSupportDirectory
        ]

        let cleanRel = decoded.replacingOccurrences(of: "^/+", with: "", options: .regularExpression)
        for dirType in searchDirs {
            if let baseDir = fileManager.urls(for: dirType, in: .userDomainMask).first {
                let cand1 = baseDir.appendingPathComponent(cleanRel)
                if fileManager.fileExists(atPath: cand1.path) {
                    return cand1
                }
                let strippedPrefix = cleanRel.replacingOccurrences(of: "^(?i)(documents|download)/+", with: "", options: .regularExpression)
                let cand2 = baseDir.appendingPathComponent("Download").appendingPathComponent(strippedPrefix)
                if fileManager.fileExists(atPath: cand2.path) {
                    return cand2
                }
                let cand3 = baseDir.appendingPathComponent(strippedPrefix)
                if fileManager.fileExists(atPath: cand3.path) {
                    return cand3
                }
            }
        }

        return nil
    }

    private func openSnifferBrowser(initialUrl: String) {
        guard let rootVC = bridgeViewController else { return }
        let snifferVC = MoriSnifferViewController(initialUrl: initialUrl) { [weak self] resultJson in
            let js = "if (window.__moriLiveSnifferCallback) { window.__moriLiveSnifferCallback(\(resultJson)); }"
            self?.bridgeViewController?.webView?.evaluateJavaScript(js, completionHandler: nil)
        }
        snifferVC.modalPresentationStyle = .fullScreen
        rootVC.present(snifferVC, animated: true, completion: nil)
    }
}

// MARK: - In-App Live Browser Sniffer
final class MoriSnifferViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private let initialUrl: String
    private let onComplete: ((String) -> Void)?

    private var webView: WKWebView!
    private let topBar = UIView()
    private let bottomBar = UIView()
    private let progressView = UIProgressView(progressViewStyle: .bar)
    private let titleLabel = UILabel()
    private let counterBadge = UILabel()
    private let backButton = UIButton(type: .system)
    private let forwardButton = UIButton(type: .system)
    private let reloadButton = UIButton(type: .system)

    private var detectedUrls = Set<String>()
    private var progressObserver: NSKeyValueObservation?

    init(initialUrl: String, onComplete: ((String) -> Void)?) {
        self.initialUrl = initialUrl
        self.onComplete = onComplete
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        setupUI()
        setupWebView()
        loadInitialPage()
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        webView.stopLoading()
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "moriMediaDetected")
        progressObserver?.invalidate()
    }

    private func setupUI() {
        view.backgroundColor = UIColor(red: 26/255, green: 25/255, blue: 23/255, alpha: 1.0)

        topBar.translatesAutoresizingMaskIntoConstraints = false
        topBar.backgroundColor = UIColor(red: 26/255, green: 25/255, blue: 23/255, alpha: 1.0)
        view.addSubview(topBar)

        let closeBtn = UIButton(type: .system)
        closeBtn.translatesAutoresizingMaskIntoConstraints = false
        closeBtn.setTitle("✕", for: .normal)
        closeBtn.setTitleColor(.white, for: .normal)
        closeBtn.titleLabel?.font = UIFont.systemFont(ofSize: 18, weight: .bold)
        closeBtn.addTarget(self, action: #selector(handleClose), for: .touchUpInside)
        topBar.addSubview(closeBtn)

        titleLabel.translatesAutoresizingMaskIntoConstraints = false
        titleLabel.textColor = .white
        titleLabel.font = UIFont.systemFont(ofSize: 13, weight: .semibold)
        titleLabel.text = initialUrl.isEmpty ? "Live Browser" : initialUrl
        titleLabel.lineBreakMode = .byTruncatingTail
        titleLabel.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        topBar.addSubview(titleLabel)

        counterBadge.translatesAutoresizingMaskIntoConstraints = false
        counterBadge.backgroundColor = UIColor(red: 229/255, green: 169/255, blue: 60/255, alpha: 1.0)
        counterBadge.textColor = UIColor(red: 26/255, green: 25/255, blue: 23/255, alpha: 1.0)
        counterBadge.font = UIFont.systemFont(ofSize: 11, weight: .bold)
        counterBadge.text = " 0 Media "
        counterBadge.textAlignment = .center
        counterBadge.layer.cornerRadius = 10
        counterBadge.clipsToBounds = true
        counterBadge.setContentCompressionResistancePriority(.required, for: .horizontal)
        topBar.addSubview(counterBadge)

        let doneBtn = UIButton(type: .system)
        doneBtn.translatesAutoresizingMaskIntoConstraints = false
        doneBtn.setTitle(" Done ", for: .normal)
        doneBtn.setTitleColor(UIColor(red: 26/255, green: 25/255, blue: 23/255, alpha: 1.0), for: .normal)
        doneBtn.backgroundColor = UIColor(red: 255/255, green: 251/255, blue: 242/255, alpha: 1.0)
        doneBtn.titleLabel?.font = UIFont.systemFont(ofSize: 12, weight: .bold)
        doneBtn.layer.cornerRadius = 6
        doneBtn.setContentCompressionResistancePriority(.required, for: .horizontal)
        doneBtn.addTarget(self, action: #selector(handleDone), for: .touchUpInside)
        topBar.addSubview(doneBtn)

        progressView.translatesAutoresizingMaskIntoConstraints = false
        progressView.progressTintColor = UIColor(red: 229/255, green: 169/255, blue: 60/255, alpha: 1.0)
        progressView.trackTintColor = .clear
        view.addSubview(progressView)

        bottomBar.translatesAutoresizingMaskIntoConstraints = false
        bottomBar.backgroundColor = UIColor(red: 26/255, green: 25/255, blue: 23/255, alpha: 1.0)
        view.addSubview(bottomBar)

        backButton.translatesAutoresizingMaskIntoConstraints = false
        backButton.setTitle("◀", for: .normal)
        backButton.setTitleColor(.white, for: .normal)
        backButton.titleLabel?.font = UIFont.systemFont(ofSize: 16, weight: .bold)
        backButton.addTarget(self, action: #selector(handleBack), for: .touchUpInside)
        bottomBar.addSubview(backButton)

        forwardButton.translatesAutoresizingMaskIntoConstraints = false
        forwardButton.setTitle("▶", for: .normal)
        forwardButton.setTitleColor(.white, for: .normal)
        forwardButton.titleLabel?.font = UIFont.systemFont(ofSize: 16, weight: .bold)
        forwardButton.addTarget(self, action: #selector(handleForward), for: .touchUpInside)
        bottomBar.addSubview(forwardButton)

        reloadButton.translatesAutoresizingMaskIntoConstraints = false
        reloadButton.setTitle("↻", for: .normal)
        reloadButton.setTitleColor(.white, for: .normal)
        reloadButton.titleLabel?.font = UIFont.systemFont(ofSize: 20, weight: .bold)
        reloadButton.addTarget(self, action: #selector(handleReload), for: .touchUpInside)
        bottomBar.addSubview(reloadButton)

        NSLayoutConstraint.activate([
            topBar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            topBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            topBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            topBar.heightAnchor.constraint(equalToConstant: 44),

            closeBtn.leadingAnchor.constraint(equalTo: topBar.leadingAnchor, constant: 12),
            closeBtn.centerYAnchor.constraint(equalTo: topBar.centerYAnchor),
            closeBtn.widthAnchor.constraint(equalToConstant: 32),

            titleLabel.leadingAnchor.constraint(equalTo: closeBtn.trailingAnchor, constant: 8),
            titleLabel.centerYAnchor.constraint(equalTo: topBar.centerYAnchor),

            counterBadge.leadingAnchor.constraint(equalTo: titleLabel.trailingAnchor, constant: 8),
            counterBadge.centerYAnchor.constraint(equalTo: topBar.centerYAnchor),
            counterBadge.heightAnchor.constraint(equalToConstant: 20),

            doneBtn.leadingAnchor.constraint(equalTo: counterBadge.trailingAnchor, constant: 8),
            doneBtn.trailingAnchor.constraint(equalTo: topBar.trailingAnchor, constant: -12),
            doneBtn.centerYAnchor.constraint(equalTo: topBar.centerYAnchor),

            progressView.topAnchor.constraint(equalTo: topBar.bottomAnchor),
            progressView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            progressView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            progressView.heightAnchor.constraint(equalToConstant: 2),

            bottomBar.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            bottomBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bottomBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bottomBar.heightAnchor.constraint(equalToConstant: 44),

            backButton.leadingAnchor.constraint(equalTo: bottomBar.leadingAnchor, constant: 20),
            backButton.centerYAnchor.constraint(equalTo: bottomBar.centerYAnchor),

            forwardButton.leadingAnchor.constraint(equalTo: backButton.trailingAnchor, constant: 24),
            forwardButton.centerYAnchor.constraint(equalTo: bottomBar.centerYAnchor),

            reloadButton.trailingAnchor.constraint(equalTo: bottomBar.trailingAnchor, constant: -20),
            reloadButton.centerYAnchor.constraint(equalTo: bottomBar.centerYAnchor),
        ])
    }

    private func setupWebView() {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = true

        let userContentController = WKUserContentController()
        userContentController.add(self, name: "moriMediaDetected")

        let snifferScriptSource = """
        (function() {
            if (window.__moriSnifferActive) return;
            window.__moriSnifferActive = true;

            function report(u, type) {
                if (!u || typeof u !== 'string') return;
                try {
                    u = new URL(u, location.href).href;
                    window.webkit.messageHandlers.moriMediaDetected.postMessage({ url: u, type: type || 'MEDIA' });
                } catch(e) {}
            }

            var origOpen = XMLHttpRequest.prototype.open;
            XMLHttpRequest.prototype.open = function(method, url) {
                if (url) report(url.toString(), 'XHR');
                return origOpen.apply(this, arguments);
            };

            var origFetch = window.fetch;
            if (origFetch) {
                window.fetch = function(input, init) {
                    var u = typeof input === 'string' ? input : (input && input.url ? input.url : '');
                    if (u) report(u, 'FETCH');
                    return origFetch.apply(this, arguments);
                };
            }

            function scan() {
                document.querySelectorAll('video, audio').forEach(function(el) {
                    if (el.src) report(el.src, el.tagName);
                    if (el.currentSrc) report(el.currentSrc, el.tagName);
                    el.querySelectorAll('source').forEach(function(s) {
                        if (s.src) report(s.src, 'SOURCE');
                    });
                });
                var bVid = document.querySelector('#gelcomVideoPlayer, video[id*="player"]');
                if (bVid) {
                    if (bVid.src) report(bVid.src, 'VIDEO');
                    if (bVid.currentSrc) report(bVid.currentSrc, 'VIDEO');
                }
                var bImg = document.querySelector('#image, #image-container img');
                if (bImg && bImg.src) report(bImg.src, 'IMAGE');

                var og = document.querySelector('meta[property="og:video"], meta[property="og:video:url"]');
                if (og && og.content) report(og.content, 'OG_VIDEO');
            }

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', scan);
            } else {
                scan();
            }
            setInterval(scan, 1500);

            var obs = new MutationObserver(scan);
            if (document.documentElement) {
                obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
            }
        })();
        """
        let userScript = WKUserScript(source: snifferScriptSource, injectionTime: .atDocumentStart, forMainFrameOnly: false)
        userContentController.addUserScript(userScript)
        config.userContentController = userContentController

        webView = WKWebView(frame: .zero, configuration: config)
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.navigationDelegate = self
        webView.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
        view.addSubview(webView)

        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: progressView.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: bottomBar.topAnchor)
        ])

        progressObserver = webView.observe(\.estimatedProgress, options: [.new]) { [weak self] wv, _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.progressView.progress = Float(wv.estimatedProgress)
                self.progressView.isHidden = wv.estimatedProgress >= 1.0
            }
        }
    }

    private func loadInitialPage() {
        var clean = initialUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        if clean.isEmpty {
            clean = "https://www.google.com"
        } else if !clean.lowercased().hasPrefix("http://") && !clean.lowercased().hasPrefix("https://") {
            clean = "https://" + clean
        }
        if let url = URL(string: clean) {
            webView.load(URLRequest(url: url))
        }
    }

    @objc private func handleClose() {
        dismiss(animated: true, completion: nil)
    }

    @objc private func handleDone() {
        let resultDict: [String: Any] = [
            "pageTitle": webView.title ?? "Live Browser Capture",
            "pageUrl": webView.url?.absoluteString ?? initialUrl,
            "urls": Array(detectedUrls)
        ]
        if let jsonData = try? JSONSerialization.data(withJSONObject: resultDict),
           let jsonString = String(data: jsonData, encoding: .utf8) {
            onComplete?(jsonString)
        }
        dismiss(animated: true, completion: nil)
    }

    @objc private func handleBack() {
        if webView.canGoBack { webView.goBack() }
    }

    @objc private func handleForward() {
        if webView.canGoForward { webView.goForward() }
    }

    @objc private func handleReload() {
        webView.reload()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "moriMediaDetected",
              let dict = message.body as? [String: Any],
              let url = dict["url"] as? String else { return }

        addDetectedUrl(url)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        detectedUrls.removeAll()
        updateBadgeUI()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        titleLabel.text = webView.title ?? webView.url?.host ?? initialUrl
        backButton.isEnabled = webView.canGoBack
        forwardButton.isEnabled = webView.canGoForward
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = navigationAction.request.url {
            let lower = url.absoluteString.lowercased()
            if isSnifferMedia(lower) {
                addDetectedUrl(url.absoluteString)
            }
            if let scheme = url.scheme?.lowercased(), scheme != "http" && scheme != "https" && scheme != "about" {
                decisionHandler(.cancel)
                return
            }
        }
        decisionHandler(.allow)
    }

    private func addDetectedUrl(_ rawUrl: String) {
        guard isSnifferMedia(rawUrl) else { return }
        if !detectedUrls.contains(rawUrl) {
            detectedUrls.insert(rawUrl)
            DispatchQueue.main.async { [weak self] in
                self?.updateBadgeUI()
            }
        }
    }

    private func updateBadgeUI() {
        counterBadge.text = " \(detectedUrls.count) Media "
        UIView.animate(withDuration: 0.15, animations: {
            self.counterBadge.transform = CGAffineTransform(scaleX: 1.15, y: 1.15)
        }) { _ in
            UIView.animate(withDuration: 0.15) {
                self.counterBadge.transform = .identity
            }
        }
    }

    // Base64 keeps adult host names out of plain-text source.
    private static func decode(_ b64: String) -> String {
        Data(base64Encoded: b64).flatMap { String(data: $0, encoding: .utf8) } ?? b64
    }
    private static let r34Host = decode("cnVsZTM0Lnh4eA==")
    private static let mediaHints = [
        ".mp4", ".m3u8", ".webm", ".mov", ".mkv", ".m4v", ".mpd",
        ".mp3", ".m4a", ".wav", ".aac", ".flac", ".opus", ".ogg",
        "/video/tos/", "tiktokcdn.com", "byteoversea.com", "akamaized.net/video/",
        "googlevideo.com/videoplayback", "video_versions", "player.vimeo.com/video",
        "fbcdn.net/v/", "mime_type=video_mp4", "mime=video",
        "wimg." + r34Host, "api-cdn." + r34Host,
        decode("cGhuY2RuLmNvbQ=="), decode("cG9ybmh1Yi5jb20=")
    ]

    // Cheap pre-filter so the badge counts media, not every request; ads and segments are dropped in JS.
    private func isSnifferMedia(_ rawUrl: String) -> Bool {
        let lower = rawUrl.lowercased()
        guard lower.hasPrefix("http://") || lower.hasPrefix("https://") else { return false }
        if Self.mediaHints.contains(where: { lower.contains($0) }) { return true }
        // Booru full-size posts live under /images/
        return (lower.contains(Self.r34Host) || lower.contains("booru")) && lower.contains("/images/") &&
            [".jpeg", ".jpg", ".png", ".gif", ".webp"].contains(where: { lower.contains($0) })
    }
}
