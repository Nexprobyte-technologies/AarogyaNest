const COMMANDS = [
  { id: 'home', title: 'Home', roles: ['guest', 'customer', 'vendor', 'staff'] },
  { id: 'back', title: 'Go back', roles: ['guest', 'customer', 'vendor', 'staff'] },
  { id: 'help', title: 'Voice command help', roles: ['guest', 'customer', 'vendor', 'staff'] },
  { id: 'readScreen', title: 'Read screen', roles: ['guest', 'customer', 'vendor', 'staff'] },
  { id: 'login', title: 'Sign in', roles: ['guest'] },
  { id: 'register', title: 'Register', roles: ['guest'] },
  { id: 'services', title: 'Services', roles: ['customer'] },
  { id: 'bookings', title: 'My Bookings', roles: ['customer', 'vendor'] },
  { id: 'notifications', title: 'Notifications', roles: ['customer', 'vendor', 'staff'] },
  { id: 'profile', title: 'Profile', roles: ['customer'] },
  { id: 'settings', title: 'Settings', roles: ['customer'] },
  { id: 'availableWork', title: 'Available Work', roles: ['staff'] },
  { id: 'duties', title: 'My Duties', roles: ['staff'] },
  { id: 'staff', title: 'Staff members', roles: ['vendor'] },
  { id: 'subscription', title: 'Subscription', roles: ['vendor'] },
  { id: 'earnings', title: 'Earnings', roles: ['vendor'] },
  { id: 'reports', title: 'My Reports', roles: ['staff', 'vendor'] },
  { id: 'extraHours', title: 'Extra hours', roles: ['staff', 'vendor'] },
];

const ENGLISH_ALIASES = {
  home: ['home', 'go home', 'main screen'],
  back: ['back', 'go back', 'previous screen'],
  help: ['help', 'commands', 'what can i say'],
  readScreen: ['read screen', 'read this screen', 'what screen is this'],
  login: ['login', 'sign in'],
  register: ['register', 'create account', 'sign up'],
  services: ['services', 'book a service', 'service categories'],
  bookings: ['bookings', 'my bookings'],
  notifications: ['notifications', 'notification', 'alerts'],
  profile: ['profile', 'my profile'],
  settings: ['settings', 'preferences'],
  availableWork: ['available work', 'open work', 'work pool'],
  duties: ['duties', 'my duties'],
  staff: ['staff', 'staff members'],
  subscription: ['subscription', 'subscription plan'],
  earnings: ['earnings', 'income'],
  reports: ['reports', 'my reports'],
  extraHours: ['extra hours', 'overtime'],
};

const LOCALIZED_ALIASES = {
  ta: {
    home: ['முகப்பு', 'முக்கிய திரை'],
    back: ['பின்செல்', 'திரும்பிச் செல்'],
    help: ['உதவி'],
    readScreen: ['திரையை வாசி', 'இது எந்தத் திரை'],
    login: ['உள்நுழை'],
    register: ['பதிவு செய்'],
    services: ['சேவைகள்', 'சேவையை முன்பதிவு செய்'],
    bookings: ['முன்பதிவுகள்', 'எனது முன்பதிவுகள்'],
    notifications: ['அறிவிப்புகள்'],
    profile: ['சுயவிவரம்'],
    settings: ['அமைப்புகள்'],
    availableWork: ['கிடைக்கும் பணிகள்'],
    duties: ['எனது பணிகள்'],
    staff: ['பணியாளர்கள்'],
    subscription: ['சந்தா'],
    earnings: ['வருமானம்'],
    reports: ['அறிக்கைகள்', 'எனது அறிக்கைகள்'],
    extraHours: ['கூடுதல் நேரம்'],
  },
  ml: {
    home: ['ഹോം', 'മുഖ്യ സ്ക്രീൻ'],
    back: ['തിരികെ', 'പിന്നിലേക്ക് പോകുക'],
    help: ['സഹായം'],
    readScreen: ['സ്ക്രീൻ വായിക്കുക', 'ഇത് ഏത് സ്ക്രീനാണ്'],
    login: ['ലോഗിൻ', 'സൈൻ ഇൻ'],
    register: ['രജിസ്റ്റർ ചെയ്യുക'],
    services: ['സേവനങ്ങൾ', 'ഒരു സേവനം ബുക്ക് ചെയ്യുക'],
    bookings: ['ബുക്കിങ്ങുകൾ', 'എന്റെ ബുക്കിങ്ങുകൾ'],
    notifications: ['അറിയിപ്പുകൾ'],
    profile: ['പ്രൊഫൈൽ'],
    settings: ['ക്രമീകരണങ്ങൾ'],
    availableWork: ['ലഭ്യമായ ജോലികൾ'],
    duties: ['എന്റെ ജോലികൾ'],
    staff: ['സ്റ്റാഫ് അംഗങ്ങൾ'],
    subscription: ['സബ്‌സ്‌ക്രിപ്‌ഷൻ'],
    earnings: ['വരുമാനം'],
    reports: ['റിപ്പോർട്ടുകൾ'],
    extraHours: ['അധിക സമയം'],
  },
  kn: {
    home: ['ಮುಖಪುಟ', 'ಮುಖ್ಯ ಪರದೆ'],
    back: ['ಹಿಂದೆ', 'ಹಿಂದಕ್ಕೆ ಹೋಗಿ'],
    help: ['ಸಹಾಯ'],
    readScreen: ['ಪರದೆಯನ್ನು ಓದಿ', 'ಇದು ಯಾವ ಪರದೆ'],
    login: ['ಲಾಗಿನ್', 'ಸೈನ್ ಇನ್'],
    register: ['ನೋಂದಣಿ'],
    services: ['ಸೇವೆಗಳು', 'ಸೇವೆಯನ್ನು ಬುಕ್ ಮಾಡಿ'],
    bookings: ['ಬುಕ್ಕಿಂಗ್‌ಗಳು', 'ನನ್ನ ಬುಕ್ಕಿಂಗ್‌ಗಳು'],
    notifications: ['ಅಧಿಸೂಚನೆಗಳು'],
    profile: ['ಪ್ರೊಫೈಲ್'],
    settings: ['ಸೆಟ್ಟಿಂಗ್‌ಗಳು'],
    availableWork: ['ಲಭ್ಯವಿರುವ ಕೆಲಸ'],
    duties: ['ನನ್ನ ಕರ್ತವ್ಯಗಳು'],
    staff: ['ಸಿಬ್ಬಂದಿ'],
    subscription: ['ಚಂದಾದಾರಿಕೆ'],
    earnings: ['ಆದಾಯ'],
    reports: ['ವರದಿಗಳು'],
    extraHours: ['ಹೆಚ್ಚುವರಿ ಸಮಯ'],
  },
  te: {
    home: ['ముఖ్యపేజీ', 'హోమ్'],
    back: ['వెనక్కి', 'వెనక్కి వెళ్లండి'],
    help: ['సహాయం'],
    readScreen: ['స్క్రీన్ చదవండి', 'ఇది ఏ స్క్రీన్'],
    login: ['లాగిన్', 'సైన్ ఇన్'],
    register: ['నమోదు'],
    services: ['సేవలు', 'సేవను బుక్ చేయండి'],
    bookings: ['బుకింగ్‌లు', 'నా బుకింగ్‌లు'],
    notifications: ['నోటిఫికేషన్‌లు'],
    profile: ['ప్రొఫైల్'],
    settings: ['సెట్టింగ్‌లు'],
    availableWork: ['అందుబాటులో ఉన్న పని'],
    duties: ['నా విధులు'],
    staff: ['సిబ్బంది'],
    subscription: ['చందా'],
    earnings: ['ఆదాయం'],
    reports: ['నివేదికలు'],
    extraHours: ['అదనపు గంటలు'],
  },
  hi: {
    home: ['होम', 'मुख्य स्क्रीन'],
    back: ['वापस', 'पीछे जाएँ'],
    help: ['मदद', 'सहायता'],
    readScreen: ['स्क्रीन पढ़ें', 'यह कौन सी स्क्रीन है'],
    login: ['लॉगिन', 'साइन इन'],
    register: ['रजिस्टर करें'],
    services: ['सेवाएँ', 'सेवा बुक करें'],
    bookings: ['बुकिंग', 'मेरी बुकिंग'],
    notifications: ['सूचनाएँ', 'नोटिफिकेशन'],
    profile: ['प्रोफ़ाइल'],
    settings: ['सेटिंग्स'],
    availableWork: ['उपलब्ध काम'],
    duties: ['मेरी ड्यूटी'],
    staff: ['स्टाफ़'],
    subscription: ['सदस्यता'],
    earnings: ['कमाई'],
    reports: ['रिपोर्ट'],
    extraHours: ['अतिरिक्त समय'],
  },
};

const TARGETS = {
  login: { guest: { name: 'Login', params: { portal: 'customer' } } },
  register: { guest: { name: 'RoleSelect', params: { mode: 'register' } } },
  services: { customer: { name: 'CustomerHome' } },
  bookings: {
    customer: { name: 'Bookings' },
    vendor: { name: 'VendorBookings' },
  },
  notifications: {
    customer: { name: 'Notifications' },
    vendor: { name: 'Notifications' },
    staff: { name: 'Notifications' },
  },
  profile: { customer: { name: 'CustomerProfile' } },
  settings: { customer: { name: 'CustomerSettings' } },
  availableWork: { staff: { name: 'StaffWorks' } },
  duties: { staff: { name: 'StaffDuties' } },
  staff: { vendor: { name: 'VendorStaff' } },
  subscription: { vendor: { name: 'VendorSubscription' } },
  earnings: { vendor: { name: 'VendorEarnings' } },
  reports: {
    staff: { name: 'StaffReports' },
    vendor: { name: 'VendorReports' },
  },
  extraHours: {
    staff: { name: 'StaffExtraHours' },
    vendor: { name: 'VendorExtraHours' },
  },
};

const normalize = (value) =>
  String(value || '')
    .toLocaleLowerCase()
    .replace(/[.,!?;:'"“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function getVoiceRole(profile) {
  const user = profile?.user;
  if (!user) return 'guest';
  if (user.role === 'customer') return 'customer';
  const partnerType = user.partnerType || user.partner_type;
  if (user.role === 'partner' && partnerType === 'vendor') return 'vendor';
  if (user.role === 'partner' && partnerType === 'staff') return 'staff';
  return 'guest';
}

export function getVoiceCommandTitle(id) {
  return COMMANDS.find((command) => command.id === id)?.title || '';
}

export function getVoiceCommandTarget(id, role) {
  return TARGETS[id]?.[role] || null;
}

export function getVoiceCommandHints(role, language = 'en') {
  return COMMANDS.filter((command) => command.roles.includes(role)).map((command) => {
    const alias =
      LOCALIZED_ALIASES[language]?.[command.id]?.[0] ||
      ENGLISH_ALIASES[command.id]?.[0] ||
      command.title;
    return { id: command.id, phrase: alias };
  });
}

export function matchVoiceCommand(transcript, role, language = 'en') {
  const spoken = normalize(transcript);
  if (!spoken) return null;

  const candidates = COMMANDS.filter((command) => command.roles.includes(role))
    .flatMap((command) => {
      const aliases = [
        ...(LOCALIZED_ALIASES[language]?.[command.id] || []),
        ...(ENGLISH_ALIASES[command.id] || []),
      ];
      return aliases.map((alias) => ({ id: command.id, alias: normalize(alias) }));
    })
    .sort((left, right) => right.alias.length - left.alias.length);

  return candidates.find(({ alias }) => spoken === alias || spoken.includes(alias))?.id || null;
}
