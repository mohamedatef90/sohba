'use client';
import BottomSheet from './BottomSheet';
import { FAMILIES, LINES, MARGINS, SIZES, THEMES, type ReaderPrefs } from '@/lib/readerPrefs';

const MODES = [
  { on: false, label: 'المصحف' },
  { on: true, label: 'قراءة' },
];

/** the mode, and in the reading mode the things that change how it looks */
export default function ReaderSheet({
  reading,
  onMode,
  prefs,
  onChange,
  onClose,
}: {
  reading: boolean;
  onMode: (reading: boolean) => void;
  prefs: ReaderPrefs;
  onChange: (patch: Partial<ReaderPrefs>) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet title="شكل القراءة" onClose={onClose}>
      <div className="rd-sheet" dir="rtl">
        <div className="rd-group">
          <span className="rd-label">الوضع</span>
          <div className="rd-chips" role="group" aria-label="الوضع">
            {MODES.map((m) => (
              <button
                key={m.label}
                type="button"
                className={`rd-chip${reading === m.on ? ' is-on' : ''}`}
                aria-pressed={reading === m.on}
                onClick={() => { if (reading !== m.on) onMode(m.on); }}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="rd-note">
            {reading
              ? 'زي الكتاب الإلكتروني: اسحب يمين أو دوس على شمال الشاشة للصفحة اللي بعدها، ودوس في النص للأدوات.'
              : 'صفحة المصحف المطبوعة كما هي. حجم الخط ونوعه والخلفية بيظهروا هنا في وضع القراءة.'}
          </p>
        </div>

        {reading ? (
          <>
            <div className="rd-group">
              <span className="rd-label">حجم الخط</span>
              <div className="rd-chips" role="group" aria-label="حجم الخط">
                {SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`rd-chip${prefs.size === s ? ' is-on' : ''}`}
                    aria-pressed={prefs.size === s}
                    onClick={() => onChange({ size: s })}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="rd-group">
              <span className="rd-label">الخط</span>
              <div className="rd-chips" role="group" aria-label="الخط">
                {FAMILIES.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className={`rd-chip${prefs.family === f.key ? ' is-on' : ''}`}
                    aria-pressed={prefs.family === f.key}
                    onClick={() => onChange({ family: f.key })}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rd-group">
              <span className="rd-label">تباعد السطور</span>
              <div className="rd-chips" role="group" aria-label="تباعد السطور">
                {LINES.map((l) => (
                  <button
                    key={l}
                    type="button"
                    className={`rd-chip${prefs.line === l ? ' is-on' : ''}`}
                    aria-pressed={prefs.line === l}
                    onClick={() => onChange({ line: l })}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div className="rd-group">
              <span className="rd-label">الهوامش</span>
              <div className="rd-chips" role="group" aria-label="الهوامش">
                {MARGINS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`rd-chip${prefs.margin === m ? ' is-on' : ''}`}
                    aria-pressed={prefs.margin === m}
                    onClick={() => onChange({ margin: m })}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="rd-group">
              <span className="rd-label">الخلفية</span>
              <div className="rd-chips" role="group" aria-label="الخلفية">
                {THEMES.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className={`rd-chip${prefs.theme === t.key ? ' is-on' : ''}`}
                    aria-pressed={prefs.theme === t.key}
                    onClick={() => onChange({ theme: t.key })}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </BottomSheet>
  );
}
