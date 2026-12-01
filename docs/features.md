# UraxOS: قائمة المزايا للمراجعة

**طريقة الاستخدام:** حط `x` داخل القوسين للميزة اللي **ترفضها**: `[x]`.
اللي تخليها `[ ]` تعني موافق. لو تبي تعدّل ميزة اكتب ملاحظتك بعدها بسطر يبدأ بـ `>`.

**العلامات بعد كل ميزة:**
- **(مبني)** شغال فعلاً في نسخة VirtualBox الحالية
- **(مخطط)** موجود في الخطة v7 أو في تصميم mockup v5
- **(مجتمع)** من أكثر الطلبات عند مستخدمي Steam Deck / PS5 / Windows / Linux
- **(جديد)** اقتراح جديد من البحث، مو موجود بالخطة

أسماء المزايا بالإنجليزي عشان تطابق اللي بيظهر في الواجهة.

---

## 1. التشغيل والإقلاع وتسجيل الدخول

- [ ] Power-on screen + startup chime — شاشة زر التشغيل والنغمة (مبني)
- [ ] Boot logo animation — الشعار يتوهج ويتعبّى أثناء الإقلاع (مخطط)
- [ ] Profile picker (PS4-style) — شاشة "Who is using the device?" (مخطط)
- [ ] Guest account — حساب ضيف بدون حفظ (مخطط)
- [ ] 4-digit PIN per user — رقم سري للملف الشخصي (مخطط)
- [ ] Switch user without reboot — تبديل المستخدم بدون إعادة تشغيل (مخطط)
- [ ] Auto login — دخول تلقائي لمستخدم واحد (مبني)
- [ ] Choose boot target: Console or PC Mode — تختار الجهاز يقلع على أي وضع (مجتمع)
- [ ] Remember last mode on boot — يرجع لآخر وضع كنت فيه (جديد)
- [ ] Face/fingerprint login (if hardware exists) — دخول بالبصمة أو الوجه (جديد)
- [ ] FIDO2 security key login — دخول بمفتاح أمان USB (مجتمع)
- [ ] Lock screen with clock, notifications count, wallpaper — شاشة قفل (مخطط)
- [ ] "Booting is slow" message on PS4 — رسالة تنبيه للشاشة السوداء على PS4 (مخطط)
- [ ] Safe mode boot — إقلاع آمن بدون إضافات لو صار خلل (جديد)
- [ ] Boot into previous version (rollback entry) — خيار الرجوع للنسخة السابقة من قائمة الإقلاع (جديد)
- [ ] Dual boot picker branded with Urax — قائمة اختيار Windows/UraxOS بشكل Urax (جديد)

## 2. Console Mode: الشاشة الرئيسية

- [ ] Horizontal tile row + focus zoom + blue ring — صف التطبيقات (مبني)
- [ ] Real app list (desktop, Flatpak, Steam) on Home — قائمة التطبيقات الحقيقية (مبني)
- [ ] Per-app animated background (Steam hero art) — خلفية لكل لعبة (مخطط)
- [ ] Status corner (Wi-Fi, BT, battery, charging) — زاوية الحالة (مخطط)
- [ ] MQM radial menu (hold L2) — القائمة النصف دائرية (مخطط)
- [ ] Quick Menu (hold UB) — القائمة السريعة الزجاجية (مخطط)
- [ ] Toasts — رسائل صغيرة أسفل الشاشة (مخطط)
- [ ] Pin any app/game to Home — تثبيت أي تطبيق بالرئيسية (مخطط)
- [ ] Reorder Home tiles — ترتيب البلاطات بنفسك (جديد)
- [ ] Folders / collections on Home — مجلدات بالرئيسية (مجتمع: أكثر طلب على PS5)
- [ ] Dynamic / animated themes — ثيمات متحركة (مجتمع: ثاني أكثر طلب على PS5)
- [ ] Recently played row — صف "آخر ما لعبت" (جديد)
- [ ] Activity cards (resume at level / chapter) — كروت تكمّل من مكانك مثل PS5 (مجتمع)
- [ ] Quick Apps inside Quick Menu — تطبيقات صغيرة داخل القائمة السريعة (مخطط)
- [ ] Fifth MQM slot assignable by user — الخانة الخامسة في MQM يحددها المستخدم (جديد)
- [x] Return to last app with one press — زر يرجعك لآخر تطبيق (جديد)
- [ ] App switcher (long press UB) like Xbox FSE — تبديل بين التطبيقات المفتوحة (مجتمع)
- [ ] Reduced effects mode (no blur/glow) — وضع خفيف للأجهزة الضعيفة (مخطط)

## 3. الألعاب والمكتبة

- [ ] App Library with tabs (All, Games, Apps, Steam, Favorites, In your account) — المكتبة (مخطط)
- [ ] Sort: last played, name, size — الترتيب (مخطط)
- [ ] Game page (hero, cover, play time, size) — صفحة اللعبة (مخطط)
- [ ] Steam library detection (libraryfolders.vdf) — يقرأ ألعاب Steam (مبني جزئياً)
- [ ] Steam art download + cache — صور الألعاب من Steam (مخطط)
- [x] Custom art for any game (SteamGridDB) — تغيير صورة أي لعبة (مجتمع: أكثر إضافة تحميل على Steam Deck)
- [ ] Non-Steam games: Epic, GOG, Amazon (Heroic) — ألعاب من متاجر ثانية (جديد)
- [ ] Add non-Steam app/game manually — إضافة أي تطبيق للمكتبة (مخطط)
- [ ] Download queue with pause/resume — قائمة التحميل (مخطط)
- [ ] Download while resting — يحمّل والجهاز نايم (مخطط)
- [ ] Per-game settings (performance, resolution, FPS cap, Proton) — إعدادات لكل لعبة (مخطط)
- [ ] Per-game controller layout — توزيع أزرار لكل لعبة (مخطط)
- [ ] Compatibility badge per game (ProtonDB) — شارة "تشتغل/ما تشتغل" (مخطط)
- [ ] Anti-cheat warning badge — تنبيه إن اللعبة فيها anti-cheat ما يشتغل على Linux (جديد)
- [ ] Collections / custom lists — مجموعات خاصة (مخطط)
- [ ] Library search with controller keyboard — بحث بالمكتبة (مخطط)
- [ ] Play time tracking per user — حساب ساعات اللعب (مخطط)
- [ ] Achievements view (Steam) — عرض الإنجازات (جديد)
- [ ] Friends list + online status (Steam) — قائمة الأصدقاء (جديد)
- [ ] Shader cache manager (size, clear, move) — إدارة كاش الشيدر (مجتمع)
- [ ] Storage cleaner (shader cache, temp, old Proton) — منظف التخزين (مجتمع)
- [ ] Emulators section (RetroArch) — قسم المحاكيات (مخطط)
- [ ] ROM auto-detect + box art for emulators — يتعرف على ألعاب المحاكيات ويجيب صورها (جديد)
- [ ] Game streaming: Moonlight / Steam Link — بث الألعاب من جهاز ثاني (مخطط)
- [ ] Cloud gaming shortcuts (Xbox Cloud, GeForce Now) as apps — ألعاب سحابية كتطبيقات (جديد)
- [ ] Minecraft Java launcher integration — Minecraft بالمكتبة (مخطط)
- [ ] Cloud save sync status per game — حالة حفظ السحابة (جديد)
- [ ] Local save backup per game (USB) — نسخ احتياطي للحفظ على فلاش (مجتمع: ناقصة في PS5)
- [ ] Frame generation (Lossless Scaling / LSFG-VK) — مضاعفة الفريمات (مجتمع)
- [ ] FSR upscaling toggle per game — تحسين الدقة (جديد)
- [ ] Quick Resume (research only) — يكمل اللعبة من نفس اللحظة (مخطط: بحث)

## 4. التصوير والتسجيل والمشاركة

- [ ] Screenshot to Gallery — سكرين شوت (مبني)
- [ ] Screen recording (PipeWire + GPU encode) — تسجيل الشاشة (مخطط)
- [ ] Instant replay buffer 5/10/15 min — حفظ آخر دقائق (مخطط)
- [ ] Share button shortcut — زر المشاركة (مخطط)
- [ ] Gallery: tabs, albums per game, viewer, favorites — المعرض (مخطط)
- [ ] Gallery: multi-select, trim clip, video playback — المعرض المرحلة 2 (مخطط)
- [ ] Set as wallpaper — تعيين كخلفية (مخطط)
- [ ] Copy to USB — نسخ للفلاش (مخطط)
- [ ] Share to Discord / phone — مشاركة (مخطط)
- [ ] Record mic + game audio separately — تسجيل المايك منفصل (جديد)
- [ ] Live streaming to Twitch / YouTube — بث مباشر (جديد)
- [ ] Screen share to friends (party) — مشاركة الشاشة مع صديق مثل PS5 (مجتمع)
- [ ] Auto-upload captures to phone — رفع تلقائي للجوال (جديد)
- [ ] Simple photo editor (crop, text) — تعديل بسيط على الصور (جديد)

## 5. الإشعارات

- [ ] Slide-in notification card + UB select — كرت الإشعار (مخطط)
- [ ] Reply to messages with controller keyboard — الرد بيد التحكم (مخطط)
- [ ] Floating video window — نافذة فيديو عائمة (مخطط)
- [ ] Notification history in Quick Menu — سجل الإشعارات (مخطط)
- [ ] Do not disturb — عدم الإزعاج (مخطط)
- [ ] Auto DND while gaming fullscreen — يسكّت تلقائياً وقت اللعب (جديد)
- [ ] Per-app notification settings — إعدادات لكل تطبيق (مخطط: مفتوح)
- [ ] Notification stacking — تكدس عدة إشعارات (مخطط: مفتوح)
- [ ] Discord / YouTube notifications captured — إشعارات Discord وYouTube (مخطط)
- [ ] Phone notifications mirrored (KDE Connect) — إشعارات الجوال تطلع بالجهاز (جديد)
- [ ] Download finished / update ready notices — إشعارات النظام (مبني في المحاكي)

## 6. يد التحكم والإدخال

- [ ] DualShock 4 / DualSense (BT + USB) — يد PS (مخطط)
- [ ] Xbox controller (xpadneo) — يد Xbox (مخطط)
- [ ] Switch Pro / 8BitDo — أيادي ثانية (جديد)
- [ ] Controller battery level in status corner — بطارية اليد (جديد)
- [ ] Controller light bar color = user color — لون ضوء اليد حسب المستخدم مثل PS4 (جديد)
- [ ] Rumble on/off + strength — الاهتزاز (مخطط)
- [ ] Stick sensitivity + dead zones — حساسية العصا (مخطط)
- [ ] Gyro support — الجايرو (مخطط)
- [ ] Touchpad as mouse — التاتش باد كماوس (جديد)
- [ ] Button remapping (system-wide) — تغيير الأزرار (مخطط)
- [ ] Multiple controllers assigned to users — كل يد لمستخدم (جديد)
- [ ] On-screen keyboard (PS-style, Arabic + English) — كيبورد الشاشة (مخطط)
- [ ] Keyboard: emoji + predictive text — إيموجي واقتراح كلمات (مخطط: مفتوح)
- [ ] Keyboard: movable / compact position — تحريك الكيبورد (مجتمع)
- [ ] Controller as mouse in PC Mode — يد التحكم كماوس (مخطط)
- [x] HDMI-CEC (TV remote controls the system) — ريموت التلفزيون يتحكم (جديد)
- [ ] Phone as controller / remote — الجوال كريموت (مخطط)

## 7. PC Mode: سطح المكتب والنوافذ

- [ ] Our desktop over hidden Plasma (layer-shell) — سطح المكتب بتصميمنا (مبني)
- [ ] Taskbar with real windows — شريط المهام (مبني)
- [ ] Start menu: search, pinned, all apps, recent — قائمة ابدأ (مخطط)
- [ ] Desktop icons + right-click menu — أيقونات سطح المكتب (مخطط)
- [ ] Window snap (halves, quarters) + snap layouts — تقسيم النوافذ (مخطط)
- [ ] Alt+Tab switcher — تبديل النوافذ (مخطط)
- [ ] Virtual desktops + task view — أسطح مكتب متعددة (مخطط)
- [ ] Quick settings flyout — الإعدادات السريعة (مخطط)
- [ ] Notification center + calendar — مركز الإشعارات والتقويم (مخطط)
- [ ] Taskbar position: bottom / left / right / top — مكان الشريط (مجتمع: من أكثر طلبات Windows 11)
- [ ] Never combine taskbar buttons option — عدم دمج النوافذ (مجتمع)
- [ ] Drag files onto taskbar apps — سحب ملف على البرنامج بالشريط (مجتمع)
- [ ] Turn off "recommended" in Start completely — إلغاء المقترحات بالكامل (مجتمع)
- [ ] Desktop widgets (clock, weather, CPU) — ويدجت (مجتمع)
- [ ] Multi-monitor: taskbar on each screen — شاشات متعددة (جديد)
- [ ] Clipboard history (Win+V) — سجل النسخ (جديد)
- [ ] Emoji picker (Win+.) — منتقي الإيموجي (جديد)
- [ ] Global search (apps, files, settings, web) — بحث شامل (مخطط)
- [ ] Touchpad gestures (3/4 finger) — إيماءات التاتش باد (مجتمع)
- [ ] Hot corners — زوايا نشطة (مجتمع)
- [ ] Window always on top / pin — نافذة فوق الكل (جديد)
- [ ] Keyboard shortcut editor — تعديل الاختصارات (جديد)
- [ ] Our window title bars (Urax decorations) — أشرطة نوافذ بتصميمنا (جديد)
- [ ] No ads, no telemetry by default — بدون إعلانات أو تتبع (مجتمع)

## 8. PC Mode: البرامج المدمجة

- [ ] Files (our own, now Dolphin) — مستكشف الملفات (مخطط، حالياً Dolphin)
- [ ] Files: tabs — تبويبات بالمستكشف (جديد)
- [ ] Files: zip/rar/7z extract + create — فك وضغط (مخطط جزئياً)
- [ ] Files: network shares (SMB) — مجلدات الشبكة (جديد)
- [ ] Files: phone storage (MTP) — ملفات الجوال (جديد)
- [ ] Task Manager (processes, graphs, startup, services) — مدير المهام (مخطط، حالياً System Monitor)
- [ ] Task Manager: GPU temp + fan speed — حرارة الكرت والمراوح (جديد)
- [ ] Terminal (now Konsole) — الطرفية (مخطط)
- [ ] Text Editor (now KWrite) — محرر نصوص (مخطط)
- [ ] Photos (now Gwenview) — الصور (مخطط)
- [ ] Calculator — الآلة الحاسبة (مخطط)
- [ ] Urax Store (Flatpak catalog) — المتجر (مخطط)
- [ ] Store: app ratings + screenshots — تقييمات وصور بالمتجر (جديد)
- [ ] Video player — مشغل فيديو (مخطط)
- [ ] Music player — مشغل موسيقى (مجتمع)
- [ ] Screenshot / snipping tool (region, window, delay) — أداة قص الشاشة (جديد)
- [ ] PDF viewer — عارض PDF (جديد)
- [ ] Clock app (alarm, timer, stopwatch) — الساعة والمنبه (جديد)
- [ ] Weather app — الطقس (جديد)
- [ ] Notes / sticky notes — ملاحظات (جديد)
- [ ] Camera app (webcam) — الكاميرا (جديد)
- [ ] Voice recorder — مسجل صوت (جديد)
- [ ] Disk manager (format USB, partitions) — إدارة الأقراص (جديد)
- [ ] Claude as a web app — Claude كتطبيق (مخطط)
- [ ] Brave / Chrome / Firefox — المتصفحات (مخطط)
- [ ] Discord, Steam, Godot, Unity, Minecraft — البرامج الأساسية (مخطط)
- [ ] Windows apps via Wine/Bottles (double-click .exe) — تشغيل برامج ويندوز (جديد)
- [x] Android apps (Waydroid) — تطبيقات أندرويد (جديد)

## 9. الإعدادات (التطبيق نفسه)

- [ ] 14 categories as in the plan — الأقسام الـ14 (مخطط)
- [ ] Settings search — بحث بالإعدادات (مخطط في PC Mode)
- [ ] Same Settings in Console and PC Mode — نفس الإعدادات بالوضعين (مخطط)
- [ ] New category: Notifications — قسم مستقل للإشعارات (جديد)
- [ ] New category: Apps (default apps, startup apps, uninstall) — قسم التطبيقات (جديد)
- [ ] New category: Time and language (time zone, date format, region) — الوقت واللغة (جديد)
- [ ] New category: Privacy (camera, mic, location per app) — الخصوصية (جديد)
- [ ] New category: Gaming (overlay, replay, game mode) — الألعاب (جديد)
- [ ] New category: Developer (SSH, logs, dev mode) — المطورين (جديد)
- [ ] Restore defaults per section — استعادة الافتراضي (مخطط)

## 10. الشبكة والاتصال

- [ ] Wi-Fi on/off + join with password — الواي فاي (مبني)
- [ ] Saved networks + forget — الشبكات المحفوظة (مخطط)
- [ ] Hidden network — شبكة مخفية (مخطط)
- [ ] Ethernet status + IP — الشبكة السلكية (مخطط)
- [ ] Connection test (speed, latency) — اختبار الاتصال (مخطط)
- [ ] Data usage per app — استهلاك البيانات (جديد)
- [ ] Metered connection (pause big downloads) — اتصال محدود (جديد)
- [ ] VPN (WireGuard / OpenVPN) — VPN (مخطط)
- [ ] Mobile hotspot (share internet) — نقطة اتصال (جديد)
- [ ] Custom DNS / DNS over HTTPS — DNS مخصص (جديد)
- [ ] Proxy settings — بروكسي (جديد)
- [ ] Airplane mode — وضع الطيران (مخطط)
- [ ] Wake on LAN — تشغيل الجهاز من الشبكة (جديد)
- [ ] Nearby share with phone (KDE Connect) — إرسال ملفات للجوال (جديد)
- [ ] Bluetooth: pair, connect, forget, battery — البلوتوث (مبني جزئياً)
- [ ] Bluetooth file transfer — نقل ملفات بالبلوتوث (جديد)

## 11. الصوت

- [ ] Volume, mute (wpctl) — الصوت (مبني)
- [ ] Output device picker (HDMI, speakers, headset) — اختيار السماعة (مخطط)
- [ ] Input device + mic level + test — المايك (جديد)
- [ ] Per-app volume mixer — صوت لكل تطبيق (جديد)
- [ ] Equalizer — معادل الصوت (جديد)
- [ ] Surround / spatial audio — صوت محيطي (مخطط)
- [ ] Noise suppression for mic (RNNoise) — إلغاء الضوضاء (جديد)
- [ ] Bluetooth codec choice (LDAC, aptX, AAC) — جودة البلوتوث (جديد)
- [ ] Interface sounds on/off — أصوات الواجهة (مخطط)
- [ ] Loudness / night mode (compress loud sounds) — وضع الليل للصوت (جديد)
- [ ] Controller headset jack audio — صوت من سماعة اليد (جديد)

## 12. الشاشة والعرض

- [ ] Resolution + refresh rate — الدقة والتردد (مخطط)
- [ ] Scaling (100–200%) — التكبير (مخطط)
- [ ] HDR — HDR (مخطط)
- [ ] VRR / FreeSync / G-Sync — التردد المتغير (مجتمع)
- [ ] Night light (blue light filter) + schedule — الإضاءة الليلية (مخطط)
- [ ] Brightness — السطوع (مخطط)
- [ ] Multi-monitor arrange — ترتيب الشاشات (جديد)
- [ ] TV overscan adjust — ضبط حواف التلفزيون (جديد)
- [ ] Color profile / saturation — الألوان (جديد)
- [ ] Screen off timer — إطفاء الشاشة (مخطط)
- [ ] Cast screen to TV (Miracast/Chromecast) — بث الشاشة للتلفزيون (جديد)

## 13. الطاقة والأداء

- [ ] Shut down / Restart (real) — إيقاف وإعادة تشغيل (مبني)
- [ ] Rest mode (suspend or screensaver) — وضع الراحة (مخطط)
- [ ] Performance modes: Saver / Balanced / Performance — أوضاع الأداء (مخطط)
- [ ] Performance overlay (FPS, temp, RAM) — شاشة الأداء فوق اللعبة (مخطط)
- [ ] Overlay: movable + choose what shows — تحريك وتخصيص الأوفرلاي (مجتمع)
- [ ] FPS limiter global — تحديد الفريمات (مخطط)
- [ ] TDP / GPU clock control (for handhelds/laptops) — التحكم بالطاقة (مجتمع)
- [ ] Fan curve control — منحنى المراوح (جديد)
- [ ] Battery health + charge limit 80% — صحة البطارية (جديد)
- [ ] Scheduled shutdown / wake — جدولة التشغيل والإطفاء (جديد)
- [ ] Auto power-off after N minutes — إطفاء تلقائي (مخطط)
- [ ] Temperature warning — تحذير الحرارة (جديد)
- [ ] Hibernate — السبات (مخطط: بحث)

## 14. التخزين والملفات

- [ ] Storage bar + used by category — مساحة التخزين (مخطط)
- [ ] Multiple Steam library drives — أكثر من قرص للألعاب (مخطط)
- [ ] Move games between drives — نقل الألعاب (مخطط)
- [ ] Clear cache — مسح الكاش (مخطط)
- [ ] Auto-mount USB + safely remove — الفلاشات (جديد)
- [ ] Format USB (FAT32/exFAT/NTFS) — تهيئة فلاش (جديد)
- [ ] Read Windows NTFS drives — قراءة أقراص ويندوز (جديد)
- [ ] Trash auto-empty after 30 days — تفريغ السلة تلقائي (جديد)
- [ ] Large files finder — كاشف الملفات الكبيرة (جديد)
- [ ] Cloud drive (Google Drive / OneDrive) in Files — التخزين السحابي (جديد)
- [ ] Disk health (SMART) — صحة القرص (جديد)

## 15. الحسابات والعائلة

- [ ] Each profile = Linux user — كل ملف مستخدم منفصل (مخطط)
- [ ] Max 5 users — حد 5 مستخدمين (مخطط)
- [ ] Avatar color / photo — صورة المستخدم (مخطط: لون فقط)
- [ ] Connected services: Steam, Twitch, YouTube, Discord, Xbox — الخدمات المرتبطة (مخطط)
- [ ] Device code linking (from phone) — الربط بالكود من الجوال (مخطط)
- [ ] Parental: daily play time — وقت اللعب اليومي (مخطط)
- [ ] Parental: age rating limit — حد العمر (مخطط)
- [ ] Parental: purchase lock — قفل الشراء (مخطط)
- [ ] Parental: web filter — فلتر مواقع (جديد)
- [ ] Parental: weekly report — تقرير أسبوعي (جديد)
- [ ] Admin vs standard user — مدير ومستخدم عادي (جديد)

## 16. الأمان والخصوصية

- [ ] PIN hashed (argon2id) + lockout — تخزين آمن للرقم السري (مخطط)
- [ ] Firewall (nftables) on by default — جدار الحماية (مخطط)
- [ ] App permissions (Flatpak sandbox) — صلاحيات التطبيقات (مخطط)
- [ ] Antivirus scan (ClamAV) optional — فحص فيروسات (مخطط: لاحقاً)
- [ ] Full disk encryption (LUKS) at install — تشفير القرص (جديد)
- [ ] Secure Boot support — Secure Boot (مخطط)
- [ ] Camera/mic in-use indicator — مؤشر الكاميرا والمايك (جديد)
- [ ] Find my device / remote lock — تحديد مكان الجهاز (جديد)
- [ ] Password manager integration (Bitwarden) — مدير كلمات المرور (جديد)
- [ ] Auto lock after idle — قفل تلقائي (مخطط)

## 17. التحديثات والنسخ الاحتياطي

- [ ] Signed OTA updates — تحديثات موقّعة (مخطط)
- [ ] Rollback to previous version — الرجوع للنسخة السابقة (مخطط)
- [ ] Update channel (stable / beta) — قناة التحديث (مخطط)
- [ ] Atomic/immutable system (like Bazzite) — نظام ثابت ما يخرب بالتحديث (جديد)
- [ ] Update in background, apply on restart — تحديث بالخلفية (مجتمع)
- [ ] Changelog shown after update — "وش الجديد" بعد التحديث (جديد)
- [ ] Driver updates (NVIDIA) inside Updates — تحديث التعريفات (جديد)
- [ ] App updates in one place — تحديث كل التطبيقات مكان واحد (جديد)
- [ ] Backup settings + saves (auto + manual) — النسخ الاحتياطي (مخطط)
- [ ] Backup to USB / cloud — مكان النسخة (جديد)
- [ ] Factory reset (never touches other disks) — إعادة ضبط المصنع (مخطط)
- [ ] Crash logs to visible folder — سجلات الأعطال (مخطط)
- [ ] One-click "send logs" report — إرسال تقرير مشكلة (جديد)

## 18. التخصيص والثيمات

- [ ] Theme color (live) — لون الثيم (مخطط)
- [ ] Wallpaper (static) — الخلفية (مبني)
- [ ] Animated / video wallpapers — خلفيات متحركة (مخطط: لاحقاً)
- [ ] Wallpaper from game art — خلفية من صورة لعبة (جديد)
- [ ] Light theme option — ثيم فاتح (جديد)
- [ ] Custom boot animation — حركة إقلاع مخصصة (مجتمع)
- [ ] Custom UI sounds pack — أصوات واجهة مخصصة (جديد)
- [ ] Icon packs — حزم أيقونات (جديد)
- [ ] Theme store / community themes — متجر ثيمات (مجتمع: CSS Loader ثاني أكثر إضافة)
- [ ] Font size + font choice — حجم ونوع الخط (مخطط)
- [ ] Clock 12h / 24h — شكل الساعة (مخطط)

## 19. سهولة الوصول

- [ ] Font size — حجم الخط (مخطط)
- [ ] High contrast — تباين عالي (مخطط)
- [ ] Reduce motion — تقليل الحركة (مخطط)
- [ ] Screen reader (Orca, Arabic + English) — قارئ الشاشة (مخطط)
- [ ] Zoom / magnifier — مكبّر الشاشة (جديد)
- [ ] Color blind filters — فلاتر عمى الألوان (جديد)
- [ ] Mono audio — صوت أحادي (جديد)
- [ ] Live captions — ترجمة نصية للصوت (جديد)
- [ ] Sticky keys / one-hand controller layout — مساعدات الأزرار (جديد)
- [ ] Bigger cursor — مؤشر أكبر (جديد)

## 20. اللغة والمنطقة

- [ ] English UI first — الواجهة إنجليزي أولاً (مخطط)
- [ ] Arabic UI + RTL pass — واجهة عربية (مخطط: لاحقاً)
- [ ] Arabic keyboard layout — كيبورد عربي (مخطط)
- [ ] Hijri calendar option — التقويم الهجري (جديد)
- [ ] Prayer times widget / notification — مواقيت الصلاة (جديد)
- [ ] Arabic numerals choice (١٢٣ / 123) — شكل الأرقام (جديد)
- [ ] Region / time zone auto — المنطقة والتوقيت (جديد)

## 21. ربط الجوال والأجهزة

- [ ] Phone remote control app — تحكم من الجوال (مخطط)
- [ ] Upload photos/files from phone — رفع من الجوال (مخطط)
- [ ] Phone notifications on UraxOS — إشعارات الجوال (جديد)
- [ ] Clipboard sync with phone — نسخ ولصق مشترك (جديد)
- [ ] Use phone as webcam/mic — الجوال ككاميرا (جديد)
- [ ] Printer support + print dialog — الطابعات (جديد)
- [ ] Webcam support — الكاميرا (جديد)
- [ ] Drawing tablet support — لوح الرسم (جديد)
- [ ] RGB lighting control (OpenRGB) — إضاءة RGB (جديد)

## 22. الوسائط والترفيه

- [ ] YouTube / Netflix as TV apps (controller friendly) — تطبيقات الفيديو بيد التحكم (مخطط عبر المتصفح)
- [x] Spotify — سبوتيفاي (جديد)
- [ ] Media controls in Quick Menu (play/pause, next) — التحكم بالموسيقى من القائمة السريعة (جديد)
- [ ] Background music while gaming — موسيقى بالخلفية وأنت تلعب (جديد)
- [ ] Discord voice in Console Mode — صوت Discord بوضع الكونسول (مخطط: لاحقاً)
- [ ] Overlay mini windows (YouTube, Discord) — نوافذ صغيرة فوق اللعبة (مخطط)
- [ ] Party chat (voice with friends) — دردشة صوتية مع الأصدقاء (جديد)
- [ ] Play USB media files (video/music) — تشغيل ملفات الفلاش (جديد)
- [ ] DLNA / Plex / Jellyfin — مكتبة الوسائط بالشبكة (جديد)

## 23. أدوات المطورين والمتقدمين

- [ ] SSH server toggle — تشغيل SSH (جديد)
- [ ] Developer mode (unlock root, read-only off) — وضع المطور (جديد)
- [ ] Plugin system for Console Mode (like Decky) — نظام إضافات (مجتمع)
- [ ] Containers (Distrobox) for other distros — تشغيل توزيعات ثانية داخل النظام (جديد)
- [ ] Virtual machines (GNOME Boxes) — أجهزة وهمية (جديد)
- [ ] System logs viewer — عارض السجلات (مخطط جزئياً)
- [ ] Remote desktop (RDP/VNC) — سطح مكتب عن بعد (جديد)

## 24. التثبيت

- [ ] Installer ISO + live USB — ملف التثبيت (مخطط)
- [ ] Dual boot beside Windows — بجانب ويندوز (مخطط)
- [ ] NVIDIA / AMD / Intel drivers auto — التعريفات تلقائية (مخطط)
- [ ] First-run setup wizard (language, Wi-Fi, user, Steam) — معالج أول تشغيل (جديد)
- [ ] Import from Windows (files, wallpaper, Wi-Fi) — نقل من ويندوز (جديد)
- [ ] VirtualBox one-click setup — تثبيت VirtualBox بضغطة (مبني)
- [ ] Windows simulator (Electron) — محاكي ويندوز (مبني)

## 25. PS4 Slim (الهدف الاختياري)

- [ ] PS4 build from same rootfs — نسخة PS4 (مخطط)
- [ ] Install to internal disk with backup warning — التثبيت على القرص الداخلي (مخطط)
- [ ] Light mode auto on PS4 — الوضع الخفيف تلقائي (مخطط)
- [ ] Screensaver instead of suspend — شاشة توقف بدل النوم (مخطط)
- [ ] USB Wi-Fi dongle fallback — دونقل واي فاي احتياطي (مخطط)
- [ ] Prefer streaming (Moonlight) for heavy games — بث الألعاب الثقيلة من PC (مخطط)

---

## أشياء ما تقدر تشتغل (عشان تعرف بس، مو للاختيار)

- ألعاب Xbox نفسها ما تشتغل على Linux. الربط بحساب Xbox ممكن (أصدقاء وإنجازات) بس.
- الألعاب اللي فيها anti-cheat يرفض Linux (مثل Call of Duty وBattlefield 6 وValorant) ما تشتغل.
- Claude Desktop ما له نسخة Linux رسمية، فيكون نسخة الويب داخل نافذة.
- Minecraft Bedrock ما له نسخة Linux رسمية، Java Edition بس.
- على PS4 الألعاب الثقيلة ضعيفة، والحل البث من PC.

## مصادر البحث

- PC Gamer: طلبات مستخدمي Steam Deck — https://www.pcgamer.com/the-most-requested-features-for-the-steam-deck-after-one-day
- GamingOnLinux: قائمة أمنيات Steam Deck — https://www.gamingonlinux.com/2022/10/my-current-little-wish-list-for-steam-deck-upgrades/page=5
- Push Square: 12 تحديث مطلوب لـ PS5 — https://www.pushsquare.com/news/2021/10/feature-12-ps5-firmware-updates-we-want-to-see
- Laptop Mag: تجربة PS5 وتحسيناتها — https://www.laptopmag.com/features/ps5-user-experience
- BleepingComputer: مزايا يبيها مستخدمو Windows 11 — https://www.bleepingcomputer.com/news/microsoft/windows-11-is-coming-soon-but-users-want-these-features-back/
- Windows Central: الناقص في Windows 11 حسب Reddit — https://www.windowscentral.com/whats-missing-windows-11-according-reddit
- Bazzite GitHub + FAQ — https://github.com/ublue-os/bazzite و https://docs.bazzite.gg/General/FAQ/
- Microsoft: Xbox Full Screen Experience — https://blogs.windows.com/windowsexperience/2025/11/24/xbox-full-screen-gaming-experience-now-available-for-windows-11-handhelds-and-in-preview-for-pcs/
- Windows Central: أفضل إضافات Decky — https://www.windowscentral.com/hardware/handheld-gaming-pc/my-top-5-decky-loader-plugins-every-steamos-and-bazzite-handheld-gaming-pc-should-use
- Nerdzap: إضافات Decky الأكثر تحميلاً — https://nerdzap.com/news/best-decky-loader-plugins-steam-deck/
- KDE Discuss Brainstorm — https://discuss.kde.org/c/brainstorm/7
- GamingOnLinux: Linux فوق 5% في استبيان Steam — https://www.gamingonlinux.com/2026/04/linux-smashes-past-5-percent-on-the-steam-survey-for-the-first-time/
