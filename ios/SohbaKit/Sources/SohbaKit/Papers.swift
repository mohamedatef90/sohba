#if os(iOS)
import UIKit

/// The system's own share, save and print screens.
@MainActor
public final class Papers: NSObject {
    public struct File: Sendable {
        let name: String
        let data: Data

        /// the name only: never a path out of the folder
        public init?(name: String, base64: String) {
            guard let data = Data(base64Encoded: base64) else { return nil }
            let last = (name as NSString).lastPathComponent
            self.name = last.isEmpty || last == "/" || last == ".." ? "sohba" : last
            self.data = data
        }
    }

    public enum Failure: LocalizedError {
        case busy, nothing
        public var errorDescription: String? { self == .busy ? "another screen is open" : "nothing to show it on" }
    }

    private var saving: CheckedContinuation<Bool, Error>?
    private var paper = CGSize.zero

    /// a fresh folder for each time: the last one's files are not needed any more
    private func write(_ files: [File], to folder: String) throws -> [URL] {
        let fm = FileManager.default
        let dir = fm.temporaryDirectory.appendingPathComponent(folder, isDirectory: true)
        try? fm.removeItem(at: dir)
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        return try files.map {
            let url = dir.appendingPathComponent($0.name)
            try $0.data.write(to: url)
            return url
        }
    }

    public func share(text: String, from host: UIViewController) { present([text], host) }

    public func share(files: [File], from host: UIViewController) throws { present(try write(files, to: "share"), host) }

    private func present(_ items: [Any], _ host: UIViewController) {
        let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
        // an iPad shows it as a bubble, and crashes without a place to point at
        sheet.popoverPresentationController?.sourceView = host.view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: host.view.bounds.midX, y: host.view.bounds.maxY - 80, width: 1, height: 1)
        host.present(sheet, animated: true)
    }

    /// true only once the file is where he chose
    public func save(_ file: File, from host: UIViewController) async throws -> Bool {
        guard saving == nil else { throw Failure.busy }
        let url = try write([file], to: "save")[0]
        return try await withCheckedThrowingContinuation { c in
            saving = c
            let picker = UIDocumentPickerViewController(forExporting: [url], asCopy: true)
            picker.delegate = self
            host.present(picker, animated: true)
        }
    }

    /// the page as its print stylesheet draws it. the preview has «save to Files»
    public func print(_ view: UIView, name: String, a5: Bool) throws {
        let job = UIPrintInteractionController.shared
        let info = UIPrintInfo.printInfo()
        info.jobName = name
        info.outputType = .general
        job.printInfo = info
        job.delegate = self
        paper = a5 ? CGSize(width: 419.5, height: 595.3) : CGSize(width: 595.3, height: 841.9)
        job.printFormatter = view.viewPrintFormatter()
        let shown = view.traitCollection.userInterfaceIdiom == .pad
            ? job.present(from: CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1), in: view, animated: true)
            : job.present(animated: true)
        if !shown { throw Failure.nothing }
    }
}

extension Papers: UIDocumentPickerDelegate {
    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { done(!urls.isEmpty) }
    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { done(false) }
    private func done(_ saved: Bool) {
        saving?.resume(returning: saved)
        saving = nil
    }
}

extension Papers: UIPrintInteractionControllerDelegate {
    public func printInteractionController(_ c: UIPrintInteractionController, choosePaper papers: [UIPrintPaper]) -> UIPrintPaper {
        UIPrintPaper.bestPaper(forPageSize: paper, withPapersFrom: papers)
    }
}
#endif
