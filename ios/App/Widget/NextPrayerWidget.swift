import SohbaKit
import SwiftUI
import WidgetKit

@main
struct NextPrayerWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "next-prayer", provider: Times()) { entry in
            NextPrayerView(entry: entry)
                .environment(\.layoutDirection, .rightToLeft)
                .environment(\.locale, Locale(identifier: "ar_EG"))
                .environment(\.timeZone, entry.zone)
        }
        .configurationDisplayName("الصلاة الجاية")
        .description("اسم الصلاة الجاية وميعادها والوقت الباقي.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline, .accessoryCircular])
    }
}

struct Entry: TimelineEntry {
    let moment: PrayerTimes.Moment
    let city: String
    let zone: TimeZone
    var date: Date { moment.from }
}

struct Times: TimelineProvider {
    /// shown in the gallery before the app was ever opened; these are not real times
    func placeholder(in context: Context) -> Entry {
        let now = Date()
        let next = ["maghrib", "isha", "fajr", "dhuhr", "asr"].enumerated().map { AdhanPlan.Adhan(at: now.addingTimeInterval(Double($0.offset + 1) * 5400), prayer: $0.element) }
        return Entry(moment: PrayerTimes(times: next, city: "القاهرة", tz: "Africa/Cairo").moments(from: now)[0], city: "القاهرة", zone: .current)
    }

    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        let all = entries()
        completion(context.isPreview && all[0].moment.next == nil ? placeholder(in: context) : all[0])
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let all = entries()
        completion(Timeline(entries: all, policy: all.last?.moment.next == nil ? .never : .atEnd))
    }

    private func entries() -> [Entry] {
        let stored = Shelf<PrayerTimes>("times").load() ?? PrayerTimes(times: [], city: "", tz: TimeZone.current.identifier)
        return stored.moments(from: Date()).map { Entry(moment: $0, city: stored.city, zone: stored.zone) }
    }
}

struct NextPrayerView: View {
    @Environment(\.widgetFamily) private var family
    let entry: Entry

    private let gold = Color(red: 0.94, green: 0.85, blue: 0.65)

    var body: some View {
        if let next = entry.moment.next { shown(next) } else { empty }
    }

    private func name(_ a: AdhanPlan.Adhan) -> String { AdhanText.prayer(a.prayer) }
    private func left(_ a: AdhanPlan.Adhan) -> Text { Text(timerInterval: entry.date...max(entry.date, a.at), countsDown: true) }

    @ViewBuilder private func shown(_ next: AdhanPlan.Adhan) -> some View {
        switch family {
        case .accessoryInline:
            Text("\(name(next)) \(Text(next.at, style: .time))")
        case .accessoryCircular:
            VStack(spacing: 0) {
                Text(name(next)).font(.caption2.bold())
                Text(next.at, style: .time).font(.caption2).minimumScaleFactor(0.6)
            }
            .lineLimit(1)
            .modifier(Ground(dark: false))
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 0) {
                Text("\(name(next)) \(Text(next.at, style: .time))").font(.headline)
                left(next).monospacedDigit()
                Text(entry.city).font(.caption2).foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .lineLimit(1)
            .modifier(Ground(dark: false))
        default:
            HStack(alignment: .top, spacing: 16) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(entry.city).font(.caption).foregroundStyle(.white.opacity(0.7))
                    Spacer(minLength: 0)
                    Text(name(next)).font(.title2.bold()).foregroundStyle(gold)
                    Text(next.at, style: .time).font(.headline)
                    left(next).font(.caption.monospacedDigit()).foregroundStyle(.white.opacity(0.7))
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if family == .systemMedium {
                    VStack(spacing: 6) {
                        ForEach(entry.moment.after, id: \.at) { a in
                            HStack { Text(name(a)); Spacer(); Text(a.at, style: .time).monospacedDigit() }.font(.caption)
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .lineLimit(1)
            .foregroundStyle(.white)
            .modifier(Ground(dark: true))
        }
    }

    private var empty: some View {
        Text("افتح صُحبة علشان المواقيت تظهر")
            .font(.caption)
            .multilineTextAlignment(.center)
            .foregroundStyle(family == .systemSmall || family == .systemMedium ? .white : .primary)
            .modifier(Ground(dark: family == .systemSmall || family == .systemMedium))
    }
}

/// iOS 17 wants the background declared, and adds the margins itself
private struct Ground: ViewModifier {
    let dark: Bool
    private var colour: Color { dark ? Color(red: 0.06, green: 0.075, blue: 0.045) : .clear }

    func body(content: Content) -> some View {
        if #available(iOS 17, *) {
            content.containerBackground(colour, for: .widget)
        } else {
            content.padding(dark ? 16 : 0).frame(maxWidth: .infinity, maxHeight: .infinity).background(colour)
        }
    }
}
