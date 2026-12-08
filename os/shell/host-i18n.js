// UraxOS Arabic. The design is written in English (owner decision: English first); this layer
// shows it in plain, neutral Arabic when the profile picks العربية (Settings > Personalization >
// Language). It translates text on screen as it appears and puts English back when switched off.
// Layout direction is not mirrored yet (the owner decides that separately); text runs right to
// left inside each label.
(function () {
  if (!window.urax || window.urax.host !== 'uraxos') return;
  const U = window.urax;

  const AR = {
    // Home, boot, accounts
    'Who is using the device?': 'من يستخدم الجهاز؟', 'Guest': 'ضيف', 'New user': 'مستخدم جديد', 'Booting': 'جارٍ التشغيل',
    'press to power on': 'اضغط للتشغيل', 'Enter your PIN': 'أدخل الرمز', 'Wrong PIN': 'رمز خاطئ', 'Welcome back': 'مرحبًا بعودتك',
    'Welcome to UraxOS': 'مرحبًا بك في UraxOS', 'Start': 'ابدأ', 'Create your profile': 'أنشئ ملفك الشخصي', 'Continue': 'متابعة',
    'Connect to the internet': 'الاتصال بالإنترنت', 'Pick your Wi-Fi network.': 'اختر شبكة Wi-Fi.', 'Skip for now': 'تخطَّ الآن',
    'Scan again': 'ابحث مجددًا', 'Sign in': 'تسجيل الدخول', 'Password': 'كلمة المرور', 'Enter the password for this account': 'أدخل كلمة مرور هذا الحساب',
    'Type a user name': 'اكتب اسم المستخدم', 'That name is taken': 'هذا الاسم مستخدم', 'PIN must be 4 digits': 'يجب أن يكون الرمز 4 أرقام',
    'Home': 'الرئيسية', 'App Library': 'مكتبة التطبيقات', 'All apps and games': 'كل التطبيقات والألعاب', 'Gallery': 'المعرض',
    'Photos and clips': 'الصور والمقاطع', 'PC Mode': 'وضع الكمبيوتر', 'Switch to the desktop': 'الانتقال إلى سطح المكتب',
    'Console Mode': 'وضع الكونسول', 'From Steam': 'من Steam', 'Game platform': 'منصة ألعاب', 'Web browser': 'متصفح الويب',
    'Your files': 'ملفاتك', 'Files': 'الملفات',
    // Quick Menu, MQM
    'Quick Menu': 'القائمة السريعة', 'Return to Home': 'العودة للرئيسية', 'Notifications': 'الإشعارات', 'Sound': 'الصوت',
    'Network and devices': 'الشبكة والأجهزة', 'Power': 'الطاقة', 'Resume': 'متابعة', 'Screenshot': 'لقطة شاشة', 'Close app': 'إغلاق التطبيق',
    'Volume up': 'رفع الصوت', 'Volume down': 'خفض الصوت', 'Mute': 'كتم', 'Rest mode': 'وضع الراحة', 'Switch user': 'تبديل المستخدم',
    'Restart': 'إعادة التشغيل', 'Shut down': 'إيقاف التشغيل', 'Back': 'رجوع', 'Do not disturb': 'عدم الإزعاج', 'Clear all': 'مسح الكل',
    'Accept': 'قبول', 'Notifications cleared': 'تم مسح الإشعارات', 'Show notifications': 'إظهار الإشعارات',
    'Log live': 'السجل المباشر', 'Log live address': 'عنوان السجل المباشر', 'FTP address': 'عنوان FTP', 'FTP login': 'دخول FTP',
    'FTP access request': 'طلب وصول عبر FTP', 'Log live access request': 'طلب وصول إلى السجل المباشر',
    'No notifications': 'لا توجد إشعارات', 'All quiet': 'لا جديد', 'Friends': 'الأصدقاء', 'Media': 'الوسائط', 'Nothing is playing': 'لا شيء قيد التشغيل',
    'Play': 'تشغيل', 'Pause': 'إيقاف مؤقت', 'Next': 'التالي', 'Previous': 'السابق', 'Settings': 'الإعدادات', 'Library': 'المكتبة',
    'Start recording': 'بدء التسجيل', 'Stop recording': 'إيقاف التسجيل', 'Go live on Twitch': 'بث مباشر على Twitch',
    'Go live on YouTube': 'بث مباشر على YouTube', 'Stop live stream': 'إيقاف البث', 'Connected devices': 'الأجهزة المتصلة',
    // Settings categories
    'Display': 'الشاشة', 'Network': 'الشبكة', 'Devices': 'الأجهزة', 'Accounts and services': 'الحسابات والخدمات',
    'Updates': 'التحديثات', 'Storage and games': 'التخزين والألعاب', 'Apps': 'التطبيقات', 'Personalization': 'التخصيص',
    'Time and language': 'الوقت واللغة', 'Security': 'الأمان', 'Accessibility': 'سهولة الاستخدام', 'Parental controls': 'الرقابة الأبوية',
    'Backup and reset': 'النسخ الاحتياطي والاستعادة', 'Developer': 'المطوّر', 'About': 'حول',
    // Settings rows
    'Resolution': 'الدقة', 'Refresh rate': 'معدل التحديث', 'Brightness': 'السطوع', 'HDR': 'HDR', 'Variable refresh rate (VRR)': 'معدل التحديث المتغيّر (VRR)',
    'Night light': 'الإضاءة الليلية', 'Keep these display settings?': 'هل تريد الاحتفاظ بإعدادات الشاشة؟', 'Keep': 'احتفاظ', 'Go back': 'تراجع',
    'Audio output': 'مخرج الصوت', 'Volume': 'مستوى الصوت', 'Microphone': 'الميكروفون', 'Input device': 'جهاز الإدخال',
    'Microphone level': 'مستوى الميكروفون', 'Test microphone': 'اختبار الميكروفون', 'Interface sounds': 'أصوات الواجهة', 'Surround sound': 'الصوت المحيطي',
    'Wi-Fi': 'Wi-Fi', 'Wi-Fi networks': 'شبكات Wi-Fi', 'Available networks': 'الشبكات المتاحة', 'Connect': 'اتصال', 'Disconnect': 'قطع الاتصال',
    'Forget': 'نسيان', 'Connected': 'متصل', 'Not connected': 'غير متصل', 'Secured': 'محمية', 'Open': 'فتح', 'Bluetooth': 'بلوتوث',
    'Bluetooth devices': 'أجهزة البلوتوث', 'Paired devices': 'الأجهزة المقترنة', 'Forget device': 'نسيان الجهاز', 'Controller': 'يد التحكم',
    'Vibration': 'الاهتزاز', 'Stick sensitivity': 'حساسية العصا', 'Light bar': 'شريط الضوء', 'Profile color': 'لون الملف الشخصي',
    'Follow the game': 'حسب اللعبة', 'Button mapping': 'توزيع الأزرار', 'Phone': 'الهاتف', 'How to link a phone': 'كيف تربط هاتفك',
    'Send files and photos': 'إرسال ملفات وصور', 'Ring my phone': 'رنّ هاتفي', 'Unlink': 'إلغاء الربط', 'Link your phone': 'اربط هاتفك',
    'Current user': 'المستخدم الحالي', 'Auto sign-in': 'تسجيل الدخول التلقائي', 'Start in': 'البدء في', 'Last used': 'آخر وضع مستخدم',
    'Connected services': 'الخدمات المرتبطة', 'Add another service': 'إضافة خدمة أخرى',
    'Battery': 'البطارية', 'Rest mode after': 'وضع الراحة بعد', 'Auto power-off': 'الإيقاف التلقائي', 'Performance mode': 'وضع الأداء',
    'Saver': 'توفير', 'Balanced': 'متوازن', 'Performance': 'أداء', 'Rest now': 'استراحة الآن', 'Never': 'أبدًا',
    'Version': 'الإصدار', 'Check for updates': 'البحث عن تحديثات', 'Download update now': 'تنزيل التحديث الآن', 'Auto update': 'التحديث التلقائي',
    'Update channel': 'قناة التحديث', 'Release': 'مستقر', 'Beta': 'تجريبي', 'Roll back to previous version': 'الرجوع للإصدار السابق',
    'Roll back?': 'الرجوع للإصدار السابق؟', 'Roll back': 'رجوع', 'UraxOS is up to date': 'UraxOS محدّث', 'An update is available': 'يوجد تحديث',
    'Storage': 'التخزين', 'Game library': 'مكتبة الألعاب', 'Shared by all profiles': 'مشتركة بين كل الملفات', 'Compatibility layer': 'طبقة التوافق',
    'Download in rest mode': 'التنزيل في وضع الراحة', 'Replay buffer': 'تسجيل آخر الدقائق', 'Move games': 'نقل الألعاب', 'Clean up': 'تنظيف',
    'Shader cache': 'ذاكرة المظللات', 'Picture cache': 'ذاكرة الصور', 'Shared game folder in Steam': 'مجلد الألعاب المشترك في Steam',
    'Default browser': 'المتصفح الافتراضي', 'Start after sign-in': 'التشغيل بعد الدخول', 'Android apps': 'تطبيقات أندرويد',
    'Set up Android apps': 'إعداد تطبيقات أندرويد', 'Windows apps': 'تطبيقات ويندوز', 'Installed apps': 'التطبيقات المثبتة',
    'Theme': 'السمة', 'Language': 'اللغة', '24-hour clock': 'نظام 24 ساعة', 'Wallpaper (picture or video)': 'الخلفية (صورة أو فيديو)',
    'Taskbar alignment (PC Mode)': 'محاذاة شريط المهام (وضع الكمبيوتر)', 'Restore defaults': 'استعادة الافتراضي', 'Text size': 'حجم النص',
    'High contrast': 'تباين عالٍ', 'Reduce motion': 'تقليل الحركة', 'Screen reader': 'قارئ الشاشة', 'Small': 'صغير', 'Medium': 'متوسط', 'Large': 'كبير',
    'Time zone': 'المنطقة الزمنية', 'Calendar': 'التقويم', 'Gregorian': 'ميلادي', 'Hijri': 'هجري', 'Today (Hijri)': 'اليوم (هجري)',
    'Prayer times': 'مواقيت الصلاة', 'City': 'المدينة', 'Prayer time notifications': 'تنبيهات مواقيت الصلاة',
    'Fajr': 'الفجر', 'Sunrise': 'الشروق', 'Dhuhr': 'الظهر', 'Asr': 'العصر', 'Maghrib': 'المغرب', 'Isha': 'العشاء',
    'Firewall': 'جدار الحماية', 'App permissions': 'أذونات التطبيقات', 'Camera and microphone': 'الكاميرا والميكروفون', 'Profile PIN': 'رمز الملف الشخصي',
    'Daily play time': 'وقت اللعب اليومي', 'Bedtime': 'وقت النوم', 'Age rating': 'التصنيف العمري', 'No limit': 'بلا حد', 'All ages': 'كل الأعمار',
    'Make administrator': 'جعله مديرًا', 'Make standard profile': 'جعله ملفًا عاديًا', 'Administrators': 'المديرون', 'Are never limited': 'لا تُطبّق عليهم القيود',
    'Play time today': 'وقت اللعب اليوم', 'Ask the administrator': 'اطلب من المدير', 'Profiles': 'الملفات الشخصية',
    'Game saves': 'حفظ الألعاب', 'Automatic backup (weekly)': 'نسخ تلقائي (أسبوعي)', 'Back up now': 'انسخ الآن', 'Restore from USB': 'استعادة من USB',
    'Restore': 'استعادة', 'Copy to USB': 'نسخ إلى USB', 'Help': 'مساعدة', 'Create a problem report': 'إنشاء تقرير مشكلة', 'Reset': 'إعادة الضبط',
    'Factory reset': 'إعادة ضبط المصنع', 'Factory reset?': 'إعادة ضبط المصنع؟', 'Are you sure?': 'هل أنت متأكد؟', 'Erase everything': 'مسح كل شيء',
    'SSH (remote terminal)': 'SSH (طرفية عن بعد)', 'Remote desktop (RDP)': 'سطح المكتب البعيد (RDP)', 'Linux containers (Distrobox)': 'حاويات لينكس (Distrobox)',
    'New container': 'حاوية جديدة', 'Logs': 'السجلات', 'System log (this start)': 'سجل النظام (هذا التشغيل)', 'This PC': 'هذا الكمبيوتر',
    'System': 'النظام', 'Memory': 'الذاكرة', 'Threads': 'الأنوية', 'Running on': 'يعمل على',
    // Library, Gallery
    'All': 'الكل', 'Games': 'الألعاب', 'Favorites': 'المفضلة', 'In your account': 'في حسابك', 'Downloads': 'التنزيلات',
    'Last played': 'آخر لعب', 'Name': 'الاسم', 'Size': 'الحجم', 'Game settings': 'إعدادات اللعبة', 'Hide game settings': 'إخفاء إعدادات اللعبة',
    'Pin to Home': 'تثبيت في الرئيسية', 'Pinned to Home': 'مثبت في الرئيسية', 'Favorite': 'مفضلة', 'Uninstall': 'إلغاء التثبيت',
    'Download': 'تنزيل', 'Update': 'تحديث', 'Cancel download': 'إلغاء التنزيل', 'Change picture': 'تغيير الصورة',
    'Controller layout': 'توزيع يد التحكم', 'Frame limit': 'حد الإطارات', 'Performance overlay': 'لوحة الأداء', 'FSR upscaling': 'تحسين الدقة FSR',
    'Frame generation': 'توليد الإطارات', 'Default': 'افتراضي', 'Auto': 'تلقائي', 'Off': 'إيقاف', 'On': 'تشغيل', 'Full': 'كامل',
    'Screenshots': 'لقطات الشاشة', 'Videos': 'الفيديوهات', 'Albums': 'الألبومات', 'Recordings': 'التسجيلات', 'Replays': 'الإعادات',
    'Today': 'اليوم', 'Yesterday': 'أمس', 'Options': 'خيارات', 'Delete': 'حذف', 'Trim clip': 'قص المقطع', 'Sort': 'ترتيب',
    // PC Mode
    'Pin to taskbar': 'تثبيت في شريط المهام', 'Unpin from taskbar': 'إلغاء التثبيت من شريط المهام', 'Quick Settings': 'إعدادات سريعة',
    'Properties': 'الخصائص', 'Open file location': 'فتح موقع الملف', 'End task': 'إنهاء المهمة', 'Close window': 'إغلاق النافذة',
    'Close all windows': 'إغلاق كل النوافذ', 'Permissions': 'الأذونات', 'Other settings': 'إعدادات أخرى', 'All files': 'كل الملفات',
    'Pictures': 'الصور', 'Camera': 'الكاميرا', 'Reset app data': 'مسح بيانات التطبيق', 'Press again to confirm': 'اضغط مرة أخرى للتأكيد',
    'Nothing is downloading': 'لا يوجد تنزيل', 'No rechargeable devices': 'لا توجد أجهزة قابلة للشحن', 'Search': 'بحث',
    'Task Manager': 'مدير المهام', 'Terminal': 'الطرفية', 'Text Editor': 'محرر النصوص', 'Photos': 'الصور', 'Calculator': 'الآلة الحاسبة',
    'Urax Store': 'متجر Urax', 'Trash': 'سلة المهملات', 'Lock': 'قفل', 'Sleep': 'سكون', 'Sign out': 'تسجيل الخروج',
    'Switch to Console Mode': 'التبديل إلى وضع الكونسول', 'Show desktop': 'إظهار سطح المكتب',
    // Dialog buttons and common words
    'OK': 'حسنًا', 'Cancel': 'إلغاء', 'Close': 'إغلاق', 'Save': 'حفظ', 'Done': 'تم', 'Yes': 'نعم', 'No': 'لا', 'More': 'المزيد',
    'Not now': 'ليس الآن', 'Link': 'ربط', 'Set up': 'إعداد', 'Select': 'اختيار', 'Move': 'تحريك', 'Change': 'تغيير',
    'Install': 'تثبيت', 'Installed': 'مثبت', 'Ready': 'جاهز', 'In progress': 'جارٍ', 'None': 'لا شيء', 'Unknown': 'غير معروف',
    'Waiting for progress…': 'بانتظار بيانات التحميل…', 'Preparing…': 'جارٍ التحضير…',
    'Downloading update': 'تحميل التحديث', 'Installing update': 'تثبيت التحديث', 'UraxOS update': 'تحديث UraxOS',
    'Paused': 'متوقف مؤقتًا', 'Pause': 'إيقاف مؤقت', 'Resume': 'استئناف',
    'Pause download': 'إيقاف التحميل مؤقتًا', 'Resume download': 'استئناف التحميل',
    'Cancel download': 'إلغاء التحميل', 'Update download canceled': 'أُلغي تنزيل التحديث',
    'Launching…': 'جارٍ التشغيل…', 'Restarting…': 'جارٍ إعادة التشغيل…',
    'Add Storage': 'إضافة مساحة تخزين', 'Additional GB': 'الغيغابايت الإضافية', 'Storage expansion': 'توسعة التخزين',
    'Restart to add storage': 'إعادة التشغيل لإضافة المساحة', 'Storage added': 'تمت إضافة المساحة', 'Storage expansion failed': 'تعذّرت توسعة التخزين',
    'Maximum Performance': 'أقصى أداء', 'Active performance controls': 'إعدادات الأداء النشطة', 'System performance profile': 'وضع أداء النظام',
    'Shutting down…': 'جارٍ إيقاف التشغيل…', 'Updating…': 'جارٍ التحديث…',
    'Screenshot saved to Gallery': 'حُفظت لقطة الشاشة في المعرض', 'Recording saved to Gallery': 'حُفظ التسجيل في المعرض',
    'You are on Home': 'أنت في الرئيسية', 'Switching to PC Mode': 'جارٍ التبديل إلى وضع الكمبيوتر', 'Signing out…': 'جارٍ تسجيل الخروج…',
    'Open apps and games will close.': 'ستُغلق التطبيقات والألعاب المفتوحة.', 'You are live': 'أنت في بث مباشر', 'Live stream ended': 'انتهى البث',
    // Batches 19-25
    'Clipboard': 'الحافظة', 'Things you copy appear here': 'ما تنسخه يظهر هنا', 'Pinned': 'مثبت', 'Pin': 'تثبيت', 'Unpin': 'إلغاء التثبيت',
    'Widgets': 'الأدوات المصغّرة', 'Weather': 'الطقس', 'Now playing': 'يُشغّل الآن', 'Focus': 'التركيز', 'End focus': 'إنهاء التركيز',
    'Notifications wait until the session ends': 'تنتظر الإشعارات حتى تنتهي الجلسة', 'Tools': 'الأدوات', 'Run': 'تشغيل',
    'Type the name of a program or command': 'اكتب اسم برنامج أو أمر', 'Disk management': 'إدارة الأقراص', 'Voice typing': 'الكتابة بالصوت',
    'Scale': 'التكبير', 'SDR brightness in HDR': 'سطوع SDR في وضع HDR', 'Wide color gamut': 'نطاق ألوان واسع', 'Multiple screens': 'شاشات متعددة',
    'Screens': 'الشاشات', 'Extend right': 'توسيع لليمين', 'Extend left': 'توسيع لليسار', 'Duplicate': 'تكرار',
    'First screen only': 'الشاشة الأولى فقط', 'Second screen only': 'الشاشة الثانية فقط', 'Mouse': 'الماوس', 'Pointer speed': 'سرعة المؤشر',
    'Left-handed buttons': 'أزرار لليد اليسرى', 'Natural scrolling': 'التمرير الطبيعي', 'Scroll speed': 'سرعة التمرير', 'Cameras': 'الكاميرات',
    'USB drives': 'أقراص USB', 'AutoPlay (ask what to do)': 'التشغيل التلقائي (اسأل ماذا أفعل)', 'Set time automatically': 'ضبط الوقت تلقائيًا',
    'Set the time and date': 'ضبط الوقت والتاريخ', 'Rename this PC': 'إعادة تسمية الكمبيوتر', 'Internet sharing': 'مشاركة الإنترنت',
    'Mobile hotspot': 'نقطة اتصال', 'Advanced': 'متقدم', 'DNS': 'DNS', 'Metered connection': 'اتصال محدود', 'Airplane mode': 'وضع الطيران',
    'Automatic': 'تلقائي', 'Family safe (blocks adult sites)': 'آمن للعائلة (يحجب مواقع البالغين)', 'Data usage': 'استهلاك البيانات',
    'Add a VPN (WireGuard or OpenVPN file)': 'إضافة VPN (ملف WireGuard أو OpenVPN)', 'Theme preset': 'سمة جاهزة', 'App mode': 'وضع التطبيقات',
    'Dark': 'داكن', 'Light': 'فاتح', 'Custom': 'مخصص', 'Lighting': 'الإضاءة', 'Match RGB lights to the theme color': 'مطابقة إضاءة RGB للون السمة',
    'Fonts': 'الخطوط', 'Add fonts': 'إضافة خطوط', 'Profile picture': 'صورة الملف الشخصي', 'Fingerprint': 'البصمة', 'Add a finger': 'إضافة إصبع',
    'Email and calendar': 'البريد والتقويم', 'Other profiles': 'ملفات أخرى', 'Delete profile': 'حذف الملف', 'Default apps': 'التطبيقات الافتراضية',
    'Email': 'البريد', 'Music': 'الموسيقى', 'Video': 'الفيديو', 'PDF': 'PDF', 'Text': 'النصوص', 'Typing': 'الكتابة',
    'Spell check in apps': 'التدقيق الإملائي في التطبيقات', 'Autocorrect': 'التصحيح التلقائي', 'Vision': 'الرؤية', 'Hearing': 'السمع',
    'Keyboard': 'لوحة المفاتيح', 'Magnifier (Win + plus / minus to zoom)': 'المكبّر (Win مع + / - للتكبير)', 'Color filters': 'فلاتر الألوان',
    'Mouse pointer size': 'حجم مؤشر الماوس', 'Normal': 'عادي', 'Larger': 'أكبر', 'Largest': 'الأكبر', 'Mono audio': 'صوت أحادي',
    'Flash the screen for alerts': 'وميض الشاشة للتنبيهات', 'Live captions': 'الترجمة الحية', 'Sticky keys': 'المفاتيح الثابتة', 'Slow keys': 'المفاتيح البطيئة',
    'Virus scan': 'فحص الفيروسات', 'Last scan': 'آخر فحص', 'Scan Downloads': 'فحص التنزيلات', 'Full scan (home folder)': 'فحص كامل (مجلد المستخدم)',
    'Device Manager (hardware list)': 'إدارة الأجهزة (قائمة القطع)', 'Device Manager': 'إدارة الأجهزة', 'Location': 'الموقع',
    'Use the dedicated graphics card': 'استخدام كرت الشاشة المنفصل',
    // PC Mode windows (Files, Task Manager, Store, Text Editor, Photos)
    'New folder': 'مجلد جديد', 'New file': 'ملف جديد', 'New text document': 'مستند نصي جديد', 'Empty Trash': 'إفراغ سلة المحذوفات',
    'Delete permanently': 'حذف نهائي', 'Cut': 'قص', 'Copy': 'نسخ', 'Paste': 'لصق', 'Rename': 'إعادة تسمية', 'Open in Terminal': 'فتح في الطرفية',
    'Show hidden files': 'إظهار الملفات المخفية', 'Hide hidden files': 'إخفاء الملفات المخفية', 'List view': 'عرض قائمة', 'Grid view': 'عرض شبكة',
    'This folder is empty': 'هذا المجلد فارغ', 'Trash is empty': 'سلة المحذوفات فارغة', 'Loading…': 'جارٍ التحميل…', 'Restored': 'تمت الاستعادة',
    'Date modified': 'تاريخ التعديل', 'Type': 'النوع', 'Modified': 'آخر تعديل', 'Owner': 'المالك', 
    'Folder': 'مجلد', 'Text document': 'مستند نصي', 'Image': 'صورة', 'Audio': 'صوت', 'Archive': 'ملف مضغوط', 'Document': 'مستند',
    'Processes': 'العمليات', 'Startup apps': 'تطبيقات بدء التشغيل', 'Details': 'التفاصيل', 'Services': 'الخدمات',
    'End process': 'إنهاء العملية', 'Utilization': 'الاستخدام', 'Model': 'الطراز', 'Up time': 'مدة التشغيل',
    'In use': 'قيد الاستخدام', 'Available': 'متاح', 'Swap': 'الذاكرة الافتراضية', 'Read speed': 'سرعة القراءة', 'Write speed': 'سرعة الكتابة',
    'Send': 'إرسال', 'Receive': 'استقبال', 'Adapter': 'المحوّل', 'Running': 'يعمل', 'Stopped': 'متوقف', 'Enabled': 'مفعّل', 'Disabled': 'معطّل',
    'Reading processes…': 'جارٍ قراءة العمليات…', 'Search Flathub': 'ابحث في Flathub', 'Searching Flathub…': 'جارٍ البحث في Flathub…',
    'No apps found': 'لا توجد تطبيقات', 'No apps installed yet': 'لا توجد تطبيقات مثبتة بعد', 
    'Browsers': 'المتصفحات', 'Creative': 'الإبداع', 'Development': 'التطوير', 'Productivity': 'الإنتاجية',
    'Save as': 'حفظ باسم', 'New': 'جديد', 'Open a text file': 'فتح ملف نصي', 'Set as desktop background': 'تعيين كخلفية لسطح المكتب',
    'No pictures here yet': 'لا توجد صور هنا بعد', 'Set as wallpaper': 'تعيين كخلفية', 'Show in Files': 'عرض في الملفات',
    'No web browser is installed yet': 'لا يوجد متصفح مثبّت بعد', 'Connection': 'الاتصال', 'IP address': 'عنوان IP',
  };

  // Messages that carry a name or number: [English start, Arabic start].
  const PREFIX = [
    ['Connected to ', 'متصل بـ '], ['Connecting to ', 'جارٍ الاتصال بـ '], ['Could not connect to ', 'تعذّر الاتصال بـ '],
    ['Starting ', 'جارٍ تشغيل '], ['Opening ', 'جارٍ فتح '], ['Welcome, ', 'أهلًا، '], ['Time zone: ', 'المنطقة الزمنية: '],
    ['UraxOS updated to ', 'تم تحديث UraxOS إلى '], ['Now playing: ', 'يُشغّل الآن: '], ['Save last ', 'احفظ آخر '],
    ['It is time for ', 'حان وقت صلاة '], ['Used today: ', 'المستخدم اليوم: '], ['Going back in ', 'التراجع خلال '],
    ['Parental controls: ', 'الرقابة الأبوية: '], ['Too many tries. Wait ', 'محاولات كثيرة. انتظر '], ['Removing ', 'جارٍ إزالة '],
  ];
  const tr = s => {
    const t = s.trim();
    if (!t) return null;
    if (AR[t]) return s.replace(t, AR[t]);
    for (const [en, ar] of PREFIX) if (t.startsWith(en)) return s.replace(en, ar);
    return null;
  };

  let on = false;
  const orig = new WeakMap();
  function walk(root) {
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = it.nextNode())) {
      const p = n.parentNode;
      if (!p || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE') continue;
      if (on) {
        const t = tr(n.nodeValue);
        if (t && t !== n.nodeValue) { if (!orig.has(n)) orig.set(n, n.nodeValue); n.nodeValue = t; if (p.setAttribute && !p.hasAttribute('dir')) p.setAttribute('dir', 'auto'); }
      } else if (orig.has(n)) { n.nodeValue = orig.get(n); orig.delete(n); }
    }
    if (on) root.querySelectorAll && root.querySelectorAll('input[placeholder]').forEach(i => { const t = tr(i.placeholder); if (t) i.placeholder = t; });
  }
  let pending = false;
  new MutationObserver(() => {
    if (!on || pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; walk(document.body); });
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  function setLang(ar) {
    if (ar === on) return;
    on = ar;
    document.documentElement.lang = ar ? 'ar' : 'en';
    document.body.style.fontFamily = ar ? "'Cairo', 'Noto Sans Arabic', system-ui, sans-serif" : '';
    walk(document.body);
  }
  // The profile's choice (Settings > Personalization > Language), shared by every surface.
  const check = () => U.svc('session', { op: 'prefs-get' }).then(r => setLang(!!(r.ok && r.result && r.result.lang && r.result.lang !== 'English')));
  check();
  // Language changes are rare: check now and then, and whenever this surface comes back into view.
  setInterval(() => { if (!document.hidden) check(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  window.addEventListener('focus', check);
  window.uraxI18n = { setLang, tr };
})();
