export type SupportedLocale = "en" | "es" | "de" | "ja" | "hi";

export interface TranslationDictionary {
  nav: {
    findTeachers: string;
    teachWithUs: string;
    liveStudio: string;
    signIn: string;
    getStarted: string;
    dashboard: string;
    signOut: string;
  };
  hero: {
    eyebrow: string;
    headline: string;
    subtext: string;
    primaryCta: string;
    secondaryCta: string;
  };
  marketplace: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    bookDemo: string;
    compare: string;
    noResults: string;
    clearFilters: string;
    verifiedBadge: string;
  };
  classroom: {
    liveChords: string;
    instruments: string;
    sheetAndBoard: string;
    tools: string;
    chatAndPeople: string;
    endClass: string;
    leaveClass: string;
    raiseHand: string;
    listeningLowConfidence: string;
  };
}

const EN: TranslationDictionary = {
  nav: {
    findTeachers: "Find Teachers",
    teachWithUs: "Teach on Platform",
    liveStudio: "Live Studio",
    signIn: "Sign in",
    getStarted: "Book a demo",
    dashboard: "Dashboard",
    signOut: "Sign out",
  },
  hero: {
    eyebrow: "Real-Time Visual Music Learning",
    headline: "See every chord as your teacher plays.",
    subtext:
      "Auditioned global instructors, live HD classrooms, real-time MIDI and audio chord detection, plus AI-built practice plans.",
    primaryCta: "Find a teacher",
    secondaryCta: "Apply to teach",
  },
  marketplace: {
    title: "Find your instructor",
    subtitle:
      "Every educator passes a live musical audition and teaching evaluation before joining the marketplace.",
    searchPlaceholder: "Search by instrument, style, or teacher name",
    bookDemo: "Book demo",
    compare: "Compare",
    noResults: "No teachers match those filters yet.",
    clearFilters: "Clear all filters",
    verifiedBadge: "Verified Educator",
  },
  classroom: {
    liveChords: "Live Chords",
    instruments: "Instruments",
    sheetAndBoard: "Sheet & Board",
    tools: "Metronome & Tuner",
    chatAndPeople: "People & Chat",
    endClass: "End class",
    leaveClass: "Leave",
    raiseHand: "Raise hand",
    listeningLowConfidence: "Listening… waiting for clear chord confidence",
  },
};

const DICTIONARIES: Record<SupportedLocale, TranslationDictionary> = {
  en: EN,
  es: {
    nav: {
      findTeachers: "Profesores",
      teachWithUs: "Enseña aquí",
      liveStudio: "Aula en vivo",
      signIn: "Iniciar sesión",
      getStarted: "Reservar demo",
      dashboard: "Panel",
      signOut: "Salir",
    },
    hero: {
      eyebrow: "Aprendizaje Musical Visual en Vivo",
      headline: "Mira cada acorde mientras tu profesor toca.",
      subtext:
        "Profesores evaluados globalmente, aulas HD en vivo, detección MIDI de acordes en tiempo real y planes de práctica IA.",
      primaryCta: "Buscar profesor",
      secondaryCta: "Postularse",
    },
    marketplace: {
      title: "Encuentra tu profesor",
      subtitle:
        "Cada educador supera una audición en vivo antes de aparecer en el directorio.",
      searchPlaceholder: "Buscar por instrumento, estilo o nombre",
      bookDemo: "Reservar demo",
      compare: "Comparar",
      noResults: "Ningún profesor coincide con estos filtros.",
      clearFilters: "Limpiar filtros",
      verifiedBadge: "Educador verificado",
    },
    classroom: {
      liveChords: "Acordes en vivo",
      instruments: "Instrumentos",
      sheetAndBoard: "Partitura y pizarra",
      tools: "Metrónomo y afinador",
      chatAndPeople: "Personas y chat",
      endClass: "Finalizar clase",
      leaveClass: "Salir",
      raiseHand: "Levantar la mano",
      listeningLowConfidence: "Escuchando… baja confianza",
    },
  },
  de: {
    nav: {
      findTeachers: "Lehrkräfte",
      teachWithUs: "Unterrichten",
      liveStudio: "Live-Studio",
      signIn: "Anmelden",
      getStarted: "Demo buchen",
      dashboard: "Dashboard",
      signOut: "Abmelden",
    },
    hero: {
      eyebrow: "Visuelles Live-Musiklernen",
      headline: "Sieh jeden Akkord beim Spielen.",
      subtext:
        "Geprüfte Lehrkräfte weltweit, HD-Unterrichtsräume, Echtzeit-MIDI-Akkorderkennung und KI-Übungspläne.",
      primaryCta: "Lehrkraft finden",
      secondaryCta: "Als Lehrkraft bewerben",
    },
    marketplace: {
      title: "Finde deine Lehrkraft",
      subtitle:
        "Jede Lehrkraft besteht ein Live-Vorspiel und eine Lehrprobe vor der Freischaltung.",
      searchPlaceholder: "Nach Instrument, Stil oder Name suchen",
      bookDemo: "Demo buchen",
      compare: "Vergleichen",
      noResults: "Keine Lehrkräfte für diese Filter gefunden.",
      clearFilters: "Filter zurücksetzen",
      verifiedBadge: "Geprüfte Lehrkraft",
    },
    classroom: {
      liveChords: "Live-Akkorde",
      instruments: "Instrumente",
      sheetAndBoard: "Noten & Tafel",
      tools: "Metronom & Tuner",
      chatAndPeople: "Teilnehmer & Chat",
      endClass: "Stunde beenden",
      leaveClass: "Verlassen",
      raiseHand: "Hand heben",
      listeningLowConfidence: "Hört zu… geringe Sicherheit",
    },
  },
  ja: {
    nav: {
      findTeachers: "講師を探す",
      teachWithUs: "講師として参加",
      liveStudio: "ライブ教室",
      signIn: "ログイン",
      getStarted: "体験予約",
      dashboard: "ダッシュボード",
      signOut: "ログアウト",
    },
    hero: {
      eyebrow: "リアルタイム視覚音楽レッスン",
      headline: "講師が弾くコードを、その場で可視化。",
      subtext:
        "オーディション済みの講師、HDライブ教室、MIDI/音響コード認識、AI練習プランをひとつに。",
      primaryCta: "講師を探す",
      secondaryCta: "講師に応募",
    },
    marketplace: {
      title: "講師を見つける",
      subtitle: "すべての講師は実技オーディションと模擬レッスンの審査を通過しています。",
      searchPlaceholder: "楽器・ジャンル・講師名で検索",
      bookDemo: "体験を予約",
      compare: "比較",
      noResults: "条件に一致する講師が見つかりません。",
      clearFilters: "条件をクリア",
      verifiedBadge: "認定講師",
    },
    classroom: {
      liveChords: "ライブコード",
      instruments: "楽器ツール",
      sheetAndBoard: "楽譜・ボード",
      tools: "メトロノーム・チューナー",
      chatAndPeople: "参加者・チャット",
      endClass: "レッスン終了",
      leaveClass: "退出",
      raiseHand: "挙手",
      listeningLowConfidence: "解析中… 信頼度不足",
    },
  },
  hi: {
    nav: {
      findTeachers: "शिक्षक खोजें",
      teachWithUs: "पढ़ाने के लिए जुड़ें",
      liveStudio: "लाइव स्टूडियो",
      signIn: "साइन इन",
      getStarted: "डेमो बुक करें",
      dashboard: "डैशबोर्ड",
      signOut: "साइन आउट",
    },
    hero: {
      eyebrow: "रियल-टाइम विज़ुअल म्यूज़िक लर्निंग",
      headline: "शिक्षक के बजाते ही हर कॉर्ड स्क्रीन पर देखें।",
      subtext:
        "ऑडिशन किए गए वैश्विक शिक्षक, लाइव HD क्लास, रियल-टाइम कॉर्ड पहचान और AI अभ्यास योजना।",
      primaryCta: "शिक्षक खोजें",
      secondaryCta: "शिक्षक आवेदन",
    },
    marketplace: {
      title: "अपना शिक्षक चुनें",
      subtitle: "हर शिक्षक लाइव ऑडिशन और साक्षात्कार के बाद ही प्लेटफॉर्म पर आता है।",
      searchPlaceholder: "वाद्ययंत्र, शैली या नाम खोजें",
      bookDemo: "डेमो बुक करें",
      compare: "तुलना करें",
      noResults: "इन फ़िल्टर से कोई शिक्षक नहीं मिला।",
      clearFilters: "फ़िल्टर साफ़ करें",
      verifiedBadge: "सत्यापित शिक्षक",
    },
    classroom: {
      liveChords: "लाइव कॉर्ड",
      instruments: "वाद्ययंत्र",
      sheetAndBoard: "शीट और बोर्ड",
      tools: "मेट्रोनोम और ट्यूनर",
      chatAndPeople: "सदस्य और चैट",
      endClass: "क्लास समाप्त",
      leaveClass: "बाहर निकलें",
      raiseHand: "हाथ उठाएं",
      listeningLowConfidence: "सुन रहे हैं… स्पष्ट कॉर्ड की प्रतीक्षा",
    },
  },
};

export function getDictionary(locale?: string): TranslationDictionary {
  const code = (locale || "en").slice(0, 2).toLowerCase() as SupportedLocale;
  return DICTIONARIES[code] || EN;
}

export const UI_LOCALES: { code: SupportedLocale; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "es", label: "ES" },
  { code: "de", label: "DE" },
  { code: "ja", label: "JA" },
  { code: "hi", label: "HI" },
];
