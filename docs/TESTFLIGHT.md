# رفع نسخة على TestFlight من GitHub

الـworkflow اسمه `testflight`، وبيشتغل بالإيد من `main` بس. بيبني النسخة من غير أي مفاتيح، وبعدها يستنى موافقة، وبعد الموافقة يوقّعها ويرفعها. مش بيبعت حاجة لمراجعة App Store.

## التجهيز، مرة واحدة
1. صُحبة تكون متسجلة كتطبيق في App Store Connect بالـBundle ID ‏`com.mohamedatefdesign.sohba`.
2. في App Store Connect: ‏Users and Access ← Integrations ← App Store Connect API، اعمل Team Key بصلاحية Admin (التوقيع السحابي للتوزيع محتاجها). ملف الـ`.p8` بينزل مرة واحدة.
3. في GitHub: ‏Settings ← Environments، اعمل environment اسمه `testflight`:
   - Required reviewers: صاحب الريبو.
   - Deployment branches: ‏`main` بس.
   - أربع secrets جوه الـenvironment نفسه، مش على الريبو:

| الاسم | القيمة |
|---|---|
| `ASC_KEY_P8` | محتوى ملف الـ`.p8` كله |
| `ASC_KEY_ID` | الـKey ID |
| `ASC_ISSUER_ID` | الـIssuer ID |
| `APPLE_TEAM_ID` | رقم الفريق |

المفتاح ما يتكتبش في الريبو ولا في أي شات.

## رفع نسخة
Actions ← `testflight` ← Run workflow على `main`، وبعدها Review deployments ← Approve.

رقم الـbuild بيزيد لوحده. رقم الإصدار (`MARKETING_VERSION`) بيتغيّر في المشروع.
