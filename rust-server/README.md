# RestoFlow Rust Standalone Server

خادم Rust مستقل يضم واجهة React المدمجة بالكامل داخل ملف تنفيذي واحد (`restoflow-server.exe` بحجم ~4.3 MB) مع قاعدة بيانات SQLite مدمجة (`WAL`) وضغط Gzip.

## التشغيل السريع (على الجهاز الحالي Windows 10/11)
شغّل الملف:
```powershell
.\target\release\restoflow-server.exe
```
- يعمل الخادم في الخلفية بدون نافذة سوداء، ويفتح الواجهة تلقائياً عبر Chrome/Edge في وضع التطبيق (`--app`).
- تُحفظ البيانات (`restoflow.db` و`uploads/` و`.secret_key`) تلقائياً في `%LOCALAPPDATA%\RestoFlow`.
- إذا كان البرنامج يعمل بالفعل، فإن تشغيله مجدداً يفتح الواجهة مباشرة دون تشغيل نسخة مكررة.

## البناء للتشغيل على Windows 7
تم بناء النسخة الحالية بأداة `rustc 1.100.1` (المخصصة لـ Windows 10+).
لإخراج ملف `.exe` يعمل على **Windows 7 SP1**، شغّل السكريبت:
```bat
build-win7.bat
```
حيث يقوم تلقائياً بتثبيت `Rust 1.75.0` (آخر إصدار يدعم Windows 7 رسمياً) وإعادة بناء `restoflow-server.exe`.

## متغيرات البيئة الاختيارية
- `RESTOFLOW_PORT`: تغيير المنفذ (الافتراضي `5000`).
- `RESTOFLOW_DATA_DIR`: تحديد مجلد حفظ قاعدة البيانات والصور.
- `RESTOFLOW_NO_BROWSER=1` أو تمرير `--no-browser`: تشغيل الخادم دون فتح المتصفح تلقائياً.
