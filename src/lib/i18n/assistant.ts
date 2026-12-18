import type { Locale } from "$lib/types/locale";

const english = {
  title: "GITA learning assistant",
  intro: "Explore a question with a source-grounded AI study aid.",
  privacy:
    "No account is needed. After approved evidence is found, your question and relevant conversation context are sent to the configured AI provider to generate an answer. GITA does not retain conversation text; this tab keeps it in session storage. Clear it any time.",
  sourceRule:
    "Answers are generated only when approved, published sources exist in your selected language. Sanskrit, reviewed translations, and editorial explanations are identified separately; another language is never substituted.",
  questionLabel: "Your question",
  placeholder: "Ask about a published verse, chapter, or teaching…",
  send: "Ask",
  sending: "Checking approved sources…",
  clear: "Clear conversation",
  suggestions: "Guided questions",
  suggestionVerse:
    "Help me understand a published verse using sources in this language.",
  suggestionChapter:
    "What approved chapter context is available for this question?",
  suggestionReflection:
    "Offer a reflection question based only on the published sources.",
  emptyTitle: "Begin with a question or verse",
  emptyBody:
    "Choose a prompt or ask about a reference. The assistant will say when verified material is not available.",
  aiLabel: "AI-generated learning aid · not scripture or a religious authority",
  citations: "Sources cited",
  sourceInfo: "Published source and provenance",
  openReference: "Open cited content",
  sourceRecord: "Open source record",
  licenseTerms: "View license terms",
  kindTranslation: "Approved translation",
  kindExplanation: "Published explanation",
  kindWordMeaning: "Published word meanings",
  kindSanskrit: "Verified Sanskrit text",
  kindChapter: "Published chapter context",
  kindWisdom: "Published wisdom content",
  reflectionTitle: "Private reflection",
  reflectionHelp:
    "This note is stored only in this browser on this device. It is not sent with your question.",
  reflectionPlaceholder: "Write a thought to revisit later…",
  saveReflection: "Save reflection on this device",
  reflectionSaved: "Reflection saved locally.",
  deleteReflection: "Delete saved reflection",
  reflectionDeleted: "Reflection removed from this device.",
  reflectionFailed:
    "Could not update this reflection on your device. Please try again.",
  statusChecking: "Checking assistant availability…",
  statusUnavailable: "The assistant is not configured right now.",
  errorEvidence:
    "No approved source material is available for this question in the selected language. No language fallback was used. Try a published verse or another question.",
  errorRateLimit:
    "You have reached the anonymous assistant limit. Please try again later.",
  errorProvider:
    "The AI service is busy or unavailable. Your question was not saved on the server; try again shortly.",
  errorUnverified:
    "The generated answer could not be verified against its citations. It was not shown; try again or open a published source.",
  errorGeneric:
    "The assistant could not complete this request. Please try again.",
  referenceContext: "Verse context",
  removeReference: "Remove verse context",
} as const;

type AssistantKey = keyof typeof english;
type AssistantDictionary = Record<AssistantKey, string>;

const dictionaries: Record<Locale, AssistantDictionary> = {
  en: english,
  hi: {
    title: "GITA अध्ययन सहायक",
    intro: "स्रोत-आधारित AI अध्ययन सहायक के साथ अपने प्रश्न को समझें।",
    privacy:
      "खाते की आवश्यकता नहीं है। स्वीकृत स्रोत मिलने के बाद आपका प्रश्न और संबंधित बातचीत उत्तर बनाने के लिए कॉन्फ़िगर किए गए AI प्रदाता को भेजे जाते हैं। GITA बातचीत का पाठ सहेजता नहीं है; यह इसी टैब के session storage में रहता है। इसे कभी भी मिटाएँ।",
    sourceRule:
      "उत्तर तभी बनेंगे जब चुनी हुई भाषा में स्वीकृत और प्रकाशित स्रोत उपलब्ध हों। संस्कृत, समीक्षित अनुवाद और संपादकीय व्याख्या अलग-अलग पहचाने जाएँगे; दूसरी भाषा का विकल्प कभी नहीं दिया जाएगा।",
    questionLabel: "आपका प्रश्न",
    placeholder: "किसी प्रकाशित श्लोक, अध्याय या शिक्षा के बारे में पूछें…",
    send: "पूछें",
    sending: "स्वीकृत स्रोत जाँचे जा रहे हैं…",
    clear: "बातचीत मिटाएँ",
    suggestions: "मार्गदर्शित प्रश्न",
    suggestionVerse:
      "इस भाषा के प्रकाशित स्रोतों से किसी श्लोक को समझने में मेरी मदद करें।",
    suggestionChapter: "इस प्रश्न के लिए अध्याय का कौन-सा स्वीकृत संदर्भ उपलब्ध है?",
    suggestionReflection: "केवल प्रकाशित स्रोतों के आधार पर मनन का एक प्रश्न दें।",
    emptyTitle: "प्रश्न या श्लोक से शुरू करें",
    emptyBody:
      "कोई सुझाव चुनें या संदर्भ के बारे में पूछें। सत्यापित सामग्री उपलब्ध न होने पर सहायक यह स्पष्ट करेगा।",
    aiLabel: "AI-निर्मित अध्ययन सहायता · शास्त्र या धार्मिक प्राधिकार नहीं",
    citations: "उद्धृत स्रोत",
    sourceInfo: "प्रकाशित स्रोत और प्रमाणिकता",
    openReference: "उद्धृत सामग्री खोलें",
    sourceRecord: "स्रोत अभिलेख खोलें",
    licenseTerms: "लाइसेंस की शर्तें देखें",
    kindTranslation: "स्वीकृत अनुवाद",
    kindExplanation: "प्रकाशित व्याख्या",
    kindWordMeaning: "प्रकाशित शब्दार्थ",
    kindSanskrit: "सत्यापित संस्कृत पाठ",
    kindChapter: "प्रकाशित अध्याय संदर्भ",
    kindWisdom: "प्रकाशित ज्ञान-सामग्री",
    reflectionTitle: "निजी मनन",
    reflectionHelp:
      "यह टिप्पणी केवल इस उपकरण के ब्राउज़र में सहेजी जाती है। यह आपके प्रश्न के साथ नहीं भेजी जाती।",
    reflectionPlaceholder: "बाद में लौटने के लिए कोई विचार लिखें…",
    saveReflection: "इस उपकरण पर मनन सहेजें",
    reflectionSaved: "मनन स्थानीय रूप से सहेजा गया।",
    deleteReflection: "सहेजा गया मनन हटाएँ",
    reflectionDeleted: "मनन इस उपकरण से हटा दिया गया।",
    reflectionFailed: "इस उपकरण पर मनन अपडेट नहीं हो सका। कृपया फिर प्रयास करें।",
    statusChecking: "सहायक की उपलब्धता जाँची जा रही है…",
    statusUnavailable: "सहायक अभी कॉन्फ़िगर नहीं है।",
    errorEvidence:
      "चुनी हुई भाषा में इस प्रश्न के लिए कोई स्वीकृत स्रोत उपलब्ध नहीं है। दूसरी भाषा का विकल्प नहीं लिया गया। प्रकाशित श्लोक या दूसरा प्रश्न आज़माएँ।",
    errorRateLimit:
      "आपने अनाम सहायक की सीमा पूरी कर ली है। कृपया बाद में फिर प्रयास करें।",
    errorProvider:
      "AI सेवा व्यस्त है या उपलब्ध नहीं है। आपका प्रश्न सर्वर पर सहेजा नहीं गया; थोड़ी देर बाद फिर प्रयास करें।",
    errorUnverified:
      "उत्तर को उसके उद्धरणों से सत्यापित नहीं किया जा सका। इसे दिखाया नहीं गया; फिर प्रयास करें या प्रकाशित स्रोत खोलें।",
    errorGeneric: "सहायक यह अनुरोध पूरा नहीं कर सका। कृपया फिर प्रयास करें।",
    referenceContext: "श्लोक संदर्भ",
    removeReference: "श्लोक संदर्भ हटाएँ",
  },
  te: {
    title: "GITA అభ్యాస సహాయకుడు",
    intro: "మూలాధారాలతో కూడిన AI అభ్యాస సహాయంతో మీ ప్రశ్నను పరిశీలించండి.",
    privacy:
      "ఖాతా అవసరం లేదు. ఆమోదిత మూలాలు దొరికిన తర్వాత, సమాధానం రూపొందించడానికి మీ ప్రశ్న మరియు సంబంధిత సంభాషణ సందర్భం కాన్ఫిగర్ చేసిన AI ప్రొవైడర్‌కు పంపబడతాయి. GITA సంభాషణ పాఠ్యాన్ని భద్రపరచదు; ఇది ఈ ట్యాబ్ session storage‌లో ఉంటుంది. ఎప్పుడైనా తొలగించండి.",
    sourceRule:
      "మీరు ఎంచుకున్న భాషలో ఆమోదిత, ప్రచురిత మూలాలు ఉన్నప్పుడే సమాధానాలు రూపొందుతాయి. సంస్కృతం, సమీక్షించిన అనువాదాలు, సంపాదకీయ వివరణలు విడిగా గుర్తించబడతాయి; మరో భాషను బదులుగా వాడము.",
    questionLabel: "మీ ప్రశ్న",
    placeholder: "ప్రచురిత శ్లోకం, అధ్యాయం లేదా బోధన గురించి అడగండి…",
    send: "అడగండి",
    sending: "ఆమోదిత మూలాలను పరిశీలిస్తున్నాం…",
    clear: "సంభాషణను తొలగించండి",
    suggestions: "మార్గదర్శక ప్రశ్నలు",
    suggestionVerse: "ఈ భాషలోని ప్రచురిత మూలాల ఆధారంగా శ్లోకాన్ని అర్థం చేసుకోవడంలో సహాయం చేయండి.",
    suggestionChapter: "ఈ ప్రశ్నకు ఏ ఆమోదిత అధ్యాయ సందర్భం అందుబాటులో ఉంది?",
    suggestionReflection: "ప్రచురిత మూలాల ఆధారంగానే ఒక మనన ప్రశ్నను సూచించండి.",
    emptyTitle: "ప్రశ్నతో లేదా శ్లోకంతో ప్రారంభించండి",
    emptyBody:
      "ఒక సూచనను ఎంచుకోండి లేదా సూచన గురించి అడగండి. ధృవీకరించిన సమాచారం అందుబాటులో లేకపోతే సహాయకుడు స్పష్టంగా చెబుతాడు.",
    aiLabel: "AI రూపొందించిన అభ్యాస సహాయం · శాస్త్రం లేదా మతాధికారం కాదు",
    citations: "ఉల్లేఖించిన మూలాలు",
    sourceInfo: "ప్రచురిత మూలం మరియు ఆధార వివరాలు",
    openReference: "ఉల్లేఖించిన విషయాన్ని తెరవండి",
    sourceRecord: "మూల వివరాలను తెరవండి",
    licenseTerms: "లైసెన్స్ నిబంధనలను చూడండి",
    kindTranslation: "ఆమోదిత అనువాదం",
    kindExplanation: "ప్రచురిత వివరణ",
    kindWordMeaning: "ప్రచురిత పదార్థాలు",
    kindSanskrit: "ధృవీకరించిన సంస్కృత పాఠం",
    kindChapter: "ప్రచురిత అధ్యాయ సందర్భం",
    kindWisdom: "ప్రచురిత జ్ఞాన విషయం",
    reflectionTitle: "వ్యక్తిగత మననం",
    reflectionHelp: "ఈ గమనిక ఈ పరికరంలోని బ్రౌజర్‌లోనే భద్రపరచబడుతుంది. మీ ప్రశ్నతో పంపబడదు.",
    reflectionPlaceholder: "తర్వాత గుర్తుచేసుకోవడానికి ఒక ఆలోచన రాయండి…",
    saveReflection: "ఈ పరికరంలో మననాన్ని భద్రపరచండి",
    reflectionSaved: "మననం స్థానికంగా భద్రపరచబడింది.",
    deleteReflection: "భద్రపరచిన మననాన్ని తొలగించండి",
    reflectionDeleted: "మననం ఈ పరికరం నుండి తొలగించబడింది.",
    reflectionFailed: "ఈ పరికరంలో మననాన్ని నవీకరించలేకపోయాం. దయచేసి మళ్లీ ప్రయత్నించండి.",
    statusChecking: "సహాయకుడి లభ్యతను పరిశీలిస్తున్నాం…",
    statusUnavailable: "సహాయకుడు ప్రస్తుతం కాన్ఫిగర్ చేయబడలేదు.",
    errorEvidence:
      "ఎంచుకున్న భాషలో ఈ ప్రశ్నకు ఆమోదిత మూల సమాచారం అందుబాటులో లేదు. మరో భాషకు మారలేదు. ప్రచురిత శ్లోకాన్ని లేదా మరో ప్రశ్నను ప్రయత్నించండి.",
    errorRateLimit:
      "అనామక సహాయకుడి వినియోగ పరిమితిని చేరుకున్నారు. దయచేసి కొంతసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.",
    errorProvider:
      "AI సేవ బిజీగా ఉంది లేదా అందుబాటులో లేదు. మీ ప్రశ్న సర్వర్‌లో భద్రపరచబడలేదు; కొద్దిసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.",
    errorUnverified:
      "సృష్టించిన సమాధానాన్ని దాని మూలాలతో ధృవీకరించలేకపోయాం. దాన్ని చూపలేదు; మళ్లీ ప్రయత్నించండి లేదా ప్రచురిత మూలాన్ని తెరవండి.",
    errorGeneric: "సహాయకుడు ఈ అభ్యర్థనను పూర్తి చేయలేకపోయాడు. దయచేసి మళ్లీ ప్రయత్నించండి.",
    referenceContext: "శ్లోక సందర్భం",
    removeReference: "శ్లోక సందర్భాన్ని తొలగించండి",
  },
  kn: {
    title: "GITA ಅಧ್ಯಯನ ಸಹಾಯಕ",
    intro: "ಮೂಲಾಧಾರಿತ AI ಅಧ್ಯಯನ ಸಹಾಯದಿಂದ ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಅನ್ವೇಷಿಸಿ.",
    privacy:
      "ಖಾತೆಯ ಅಗತ್ಯವಿಲ್ಲ. ಅನುಮೋದಿತ ಮೂಲಗಳು ಸಿಕ್ಕಿದ ನಂತರ, ಉತ್ತರ ರಚಿಸಲು ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಮತ್ತು ಸಂಬಂಧಿತ ಸಂಭಾಷಣೆಯನ್ನು ಸಂರಚಿಸಿದ AI ಪೂರೈಕೆದಾರರಿಗೆ ಕಳುಹಿಸಲಾಗುತ್ತದೆ. GITA ಸಂಭಾಷಣೆಯ ಪಠ್ಯವನ್ನು ಉಳಿಸುವುದಿಲ್ಲ; ಅದು ಈ ಟ್ಯಾಬ್‌ನ session storage ನಲ್ಲಿ ಇರುತ್ತದೆ. ಬೇಕಾದಾಗ ತೆರವುಗೊಳಿಸಿ.",
    sourceRule:
      "ನೀವು ಆಯ್ಕೆ ಮಾಡಿದ ಭಾಷೆಯಲ್ಲಿ ಅನುಮೋದಿತ, ಪ್ರಕಟಿತ ಮೂಲಗಳಿದ್ದಾಗ ಮಾತ್ರ ಉತ್ತರ ರಚಿಸಲಾಗುತ್ತದೆ. ಸಂಸ್ಕೃತ, ಪರಿಶೀಲಿತ ಅನುವಾದ ಮತ್ತು ಸಂಪಾದಕೀಯ ವಿವರಣೆಯನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ಗುರುತಿಸಲಾಗುತ್ತದೆ; ಬೇರೆ ಭಾಷೆಯನ್ನು ಬದಲಿಯಾಗಿ ಬಳಸುವುದಿಲ್ಲ.",
    questionLabel: "ನಿಮ್ಮ ಪ್ರಶ್ನೆ",
    placeholder: "ಪ್ರಕಟಿತ ಶ್ಲೋಕ, ಅಧ್ಯಾಯ ಅಥವಾ ಬೋಧನೆಯ ಕುರಿತು ಕೇಳಿ…",
    send: "ಕೇಳಿ",
    sending: "ಅನುಮೋದಿತ ಮೂಲಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…",
    clear: "ಸಂಭಾಷಣೆಯನ್ನು ತೆರವುಗೊಳಿಸಿ",
    suggestions: "ಮಾರ್ಗದರ್ಶಿತ ಪ್ರಶ್ನೆಗಳು",
    suggestionVerse:
      "ಈ ಭಾಷೆಯ ಪ್ರಕಟಿತ ಮೂಲಗಳನ್ನು ಬಳಸಿ ಒಂದು ಶ್ಲೋಕವನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲು ಸಹಾಯ ಮಾಡಿ.",
    suggestionChapter: "ಈ ಪ್ರಶ್ನೆಗೆ ಯಾವ ಅನುಮೋದಿತ ಅಧ್ಯಾಯದ ಸಂದರ್ಭ ಲಭ್ಯವಿದೆ?",
    suggestionReflection: "ಪ್ರಕಟಿತ ಮೂಲಗಳನ್ನಷ್ಟೇ ಆಧರಿಸಿ ಒಂದು ಚಿಂತನಾ ಪ್ರಶ್ನೆಯನ್ನು ಸೂಚಿಸಿ.",
    emptyTitle: "ಪ್ರಶ್ನೆ ಅಥವಾ ಶ್ಲೋಕದಿಂದ ಪ್ರಾರಂಭಿಸಿ",
    emptyBody:
      "ಒಂದು ಸೂಚನೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ ಅಥವಾ ಉಲ್ಲೇಖದ ಕುರಿತು ಕೇಳಿ. ಪರಿಶೀಲಿತ ಮಾಹಿತಿ ಇಲ್ಲದಿದ್ದರೆ ಸಹಾಯಕನು ಅದನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ತಿಳಿಸುತ್ತಾನೆ.",
    aiLabel: "AI ರಚಿಸಿದ ಅಧ್ಯಯನ ಸಹಾಯ · ಶಾಸ್ತ್ರವಲ್ಲ ಅಥವಾ ಧಾರ್ಮಿಕ ಪ್ರಾಧಿಕಾರವಲ್ಲ",
    citations: "ಉಲ್ಲೇಖಿಸಿದ ಮೂಲಗಳು",
    sourceInfo: "ಪ್ರಕಟಿತ ಮೂಲ ಮತ್ತು ಅದರ ಆಧಾರ",
    openReference: "ಉಲ್ಲೇಖಿತ ವಿಷಯವನ್ನು ತೆರೆಯಿರಿ",
    sourceRecord: "ಮೂಲ ದಾಖಲೆಯನ್ನು ತೆರೆಯಿರಿ",
    licenseTerms: "ಪರವಾನಗಿ ನಿಯಮಗಳನ್ನು ನೋಡಿ",
    kindTranslation: "ಅನುಮೋದಿತ ಅನುವಾದ",
    kindExplanation: "ಪ್ರಕಟಿತ ವಿವರಣೆ",
    kindWordMeaning: "ಪ್ರಕಟಿತ ಪದಾರ್ಥಗಳು",
    kindSanskrit: "ಪರಿಶೀಲಿತ ಸಂಸ್ಕೃತ ಪಠ್ಯ",
    kindChapter: "ಪ್ರಕಟಿತ ಅಧ್ಯಾಯ ಸಂದರ್ಭ",
    kindWisdom: "ಪ್ರಕಟಿತ ಜ್ಞಾನ ವಿಷಯ",
    reflectionTitle: "ಖಾಸಗಿ ಚಿಂತನೆ",
    reflectionHelp:
      "ಈ ಟಿಪ್ಪಣಿ ಈ ಸಾಧನದ ಬ್ರೌಸರ್‌ನಲ್ಲೇ ಉಳಿಯುತ್ತದೆ. ನಿಮ್ಮ ಪ್ರಶ್ನೆಯೊಂದಿಗೆ ಕಳುಹಿಸಲಾಗುವುದಿಲ್ಲ.",
    reflectionPlaceholder: "ನಂತರ ನೆನಪಿಸಿಕೊಳ್ಳಲು ಒಂದು ಆಲೋಚನೆ ಬರೆಯಿರಿ…",
    saveReflection: "ಈ ಸಾಧನದಲ್ಲಿ ಚಿಂತನೆಯನ್ನು ಉಳಿಸಿ",
    reflectionSaved: "ಚಿಂತನೆ ಸ್ಥಳೀಯವಾಗಿ ಉಳಿಸಲಾಗಿದೆ.",
    deleteReflection: "ಉಳಿಸಿದ ಚಿಂತನೆಯನ್ನು ಅಳಿಸಿ",
    reflectionDeleted: "ಚಿಂತನೆಯನ್ನು ಈ ಸಾಧನದಿಂದ ಅಳಿಸಲಾಗಿದೆ.",
    reflectionFailed: "ಈ ಸಾಧನದಲ್ಲಿ ಚಿಂತನೆಯನ್ನು ನವೀಕರಿಸಲಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    statusChecking: "ಸಹಾಯಕ ಲಭ್ಯತೆಯನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…",
    statusUnavailable: "ಸಹಾಯಕವನ್ನು ಈಗ ಹೊಂದಿಸಲಾಗಿಲ್ಲ.",
    errorEvidence:
      "ಆಯ್ಕೆ ಮಾಡಿದ ಭಾಷೆಯಲ್ಲಿ ಈ ಪ್ರಶ್ನೆಗೆ ಅನುಮೋದಿತ ಮೂಲ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ. ಬೇರೆ ಭಾಷೆಯ ವಿಷಯಕ್ಕೆ ಬದಲಿಸಲಾಗಿಲ್ಲ. ಪ್ರಕಟಿತ ಶ್ಲೋಕ ಅಥವಾ ಬೇರೆ ಪ್ರಶ್ನೆಯನ್ನು ಪ್ರಯತ್ನಿಸಿ.",
    errorRateLimit:
      "ಅನಾಮಧೇಯ ಸಹಾಯಕದ ಮಿತಿಯನ್ನು ತಲುಪಿದ್ದೀರಿ. ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    errorProvider:
      "AI ಸೇವೆ ಕಾರ್ಯನಿರತವಾಗಿದೆ ಅಥವಾ ಲಭ್ಯವಿಲ್ಲ. ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಸರ್ವರ್‌ನಲ್ಲಿ ಉಳಿಸಿಲ್ಲ; ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.",
    errorUnverified:
      "ರಚಿಸಿದ ಉತ್ತರವನ್ನು ಅದರ ಉಲ್ಲೇಖಗಳಿಂದ ಪರಿಶೀಲಿಸಲಾಗಲಿಲ್ಲ. ಅದನ್ನು ತೋರಿಸಲಿಲ್ಲ; ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಪ್ರಕಟಿತ ಮೂಲವನ್ನು ತೆರೆಯಿರಿ.",
    errorGeneric: "ಸಹಾಯಕ ಈ ವಿನಂತಿಯನ್ನು ಪೂರ್ಣಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    referenceContext: "ಶ್ಲೋಕ ಸಂದರ್ಭ",
    removeReference: "ಶ್ಲೋಕ ಸಂದರ್ಭವನ್ನು ತೆಗೆದುಹಾಕಿ",
  },
  ta: {
    title: "GITA கற்றல் உதவியாளர்",
    intro: "ஆதாரங்களுடன் பதிலளிக்கும் AI கற்றல் உதவியைக் கொண்டு உங்கள் கேள்வியை ஆராயுங்கள்.",
    privacy:
      "கணக்கு தேவையில்லை. அங்கீகரிக்கப்பட்ட ஆதாரங்கள் கிடைத்த பிறகு, பதிலை உருவாக்க உங்கள் கேள்வியும் தொடர்புடைய உரையாடலும் அமைக்கப்பட்ட AI வழங்குநருக்கு அனுப்பப்படும். GITA உரையாடல் உரையைச் சேமிப்பதில்லை; அது இந்தத் தாவலின் session storage-இல் இருக்கும். எப்போது வேண்டுமானாலும் அழிக்கலாம்.",
    sourceRule:
      "நீங்கள் தேர்ந்தெடுத்த மொழியில் அங்கீகரிக்கப்பட்ட, வெளியிடப்பட்ட ஆதாரங்கள் இருந்தால் மட்டுமே பதில்கள் உருவாக்கப்படும். சமஸ்கிருதம், சரிபார்க்கப்பட்ட மொழிபெயர்ப்பு, ஆசிரியர் விளக்கம் ஆகியவை தனித்தனியாகக் குறிக்கப்படும்; வேறு மொழி மாற்றாகப் பயன்படுத்தப்படாது.",
    questionLabel: "உங்கள் கேள்வி",
    placeholder: "வெளியிடப்பட்ட செய்யுள், அத்தியாயம் அல்லது போதனை பற்றி கேளுங்கள்…",
    send: "கேளுங்கள்",
    sending: "அங்கீகரிக்கப்பட்ட ஆதாரங்கள் சரிபார்க்கப்படுகின்றன…",
    clear: "உரையாடலை அழிக்கவும்",
    suggestions: "வழிகாட்டும் கேள்விகள்",
    suggestionVerse:
      "இந்த மொழியில் வெளியிடப்பட்ட ஆதாரங்களைப் பயன்படுத்தி ஒரு செய்யுளைப் புரிந்துகொள்ள உதவுங்கள்.",
    suggestionChapter:
      "இந்தக் கேள்விக்கு எந்த அங்கீகரிக்கப்பட்ட அத்தியாயச் சூழல் கிடைக்கிறது?",
    suggestionReflection:
      "வெளியிடப்பட்ட ஆதாரங்களை மட்டுமே கொண்டு ஒரு சிந்தனைக் கேள்வியைத் தருங்கள்.",
    emptyTitle: "கேள்வி அல்லது செய்யுளுடன் தொடங்குங்கள்",
    emptyBody:
      "ஒரு பரிந்துரையைத் தேர்ந்தெடுக்கவும் அல்லது செய்யுள் குறிப்பைப் பற்றி கேட்கவும். சரிபார்க்கப்பட்ட தகவல் இல்லையெனில் உதவியாளர் அதைத் தெளிவாகச் சொல்வார்.",
    aiLabel: "AI உருவாக்கிய கற்றல் உதவி · வேதமோ மத அதிகாரமோ அல்ல",
    citations: "மேற்கோள் காட்டிய ஆதாரங்கள்",
    sourceInfo: "வெளியிடப்பட்ட ஆதாரமும் அதன் விவரமும்",
    openReference: "மேற்கோள் காட்டிய உள்ளடக்கத்தைத் திறக்கவும்",
    sourceRecord: "ஆதாரப் பதிவைத் திறக்கவும்",
    licenseTerms: "உரிம நிபந்தனைகளைப் பார்க்கவும்",
    kindTranslation: "அங்கீகரிக்கப்பட்ட மொழிபெயர்ப்பு",
    kindExplanation: "வெளியிடப்பட்ட விளக்கம்",
    kindWordMeaning: "வெளியிடப்பட்ட சொற்பொருள்கள்",
    kindSanskrit: "சரிபார்க்கப்பட்ட சமஸ்கிருதப் பாடம்",
    kindChapter: "வெளியிடப்பட்ட அத்தியாயச் சூழல்",
    kindWisdom: "வெளியிடப்பட்ட ஞான உள்ளடக்கம்",
    reflectionTitle: "தனிப்பட்ட சிந்தனை",
    reflectionHelp:
      "இந்தக் குறிப்பு இந்தச் சாதனத்தின் உலாவியில் மட்டுமே சேமிக்கப்படும். உங்கள் கேள்வியுடன் அனுப்பப்படாது.",
    reflectionPlaceholder: "பிறகு நினைவுகூர ஒரு எண்ணத்தை எழுதுங்கள்…",
    saveReflection: "இந்தச் சாதனத்தில் சிந்தனையைச் சேமிக்கவும்",
    reflectionSaved: "சிந்தனை இந்தச் சாதனத்தில் சேமிக்கப்பட்டது.",
    deleteReflection: "சேமித்த சிந்தனையை நீக்கவும்",
    reflectionDeleted: "சிந்தனை இந்தச் சாதனத்திலிருந்து நீக்கப்பட்டது.",
    reflectionFailed:
      "இந்தச் சாதனத்தில் சிந்தனையைப் புதுப்பிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
    statusChecking: "உதவியாளர் கிடைக்குமா எனச் சரிபார்க்கப்படுகிறது…",
    statusUnavailable: "உதவியாளர் இப்போது அமைக்கப்படவில்லை.",
    errorEvidence:
      "தேர்ந்தெடுத்த மொழியில் இந்தக் கேள்விக்கு அங்கீகரிக்கப்பட்ட ஆதாரம் இல்லை. வேறு மொழிக்குத் தானாக மாறவில்லை. வெளியிடப்பட்ட செய்யுளையோ வேறு கேள்வியையோ முயற்சிக்கவும்.",
    errorRateLimit:
      "பெயரில்லா உதவியாளருக்கான வரம்பை அடைந்துவிட்டீர்கள். சிறிது நேரம் கழித்து முயற்சிக்கவும்.",
    errorProvider:
      "AI சேவை busy ஆக உள்ளது அல்லது கிடைக்கவில்லை. உங்கள் கேள்வி சேவையகத்தில் சேமிக்கப்படவில்லை; சிறிது நேரம் கழித்து முயற்சிக்கவும்.",
    errorUnverified:
      "உருவாக்கப்பட்ட பதிலை அதன் ஆதாரங்களால் சரிபார்க்க முடியவில்லை. அது காட்டப்படவில்லை; மீண்டும் முயற்சிக்கவும் அல்லது வெளியிடப்பட்ட ஆதாரத்தைத் திறக்கவும்.",
    errorGeneric:
      "உதவியாளரால் இந்தக் கோரிக்கையை நிறைவேற்ற முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
    referenceContext: "செய்யுள் சூழல்",
    removeReference: "செய்யுள் சூழலை நீக்கவும்",
  },
  ml: {
    title: "GITA പഠന സഹായി",
    intro: "ഉറവിടങ്ങളെ അടിസ്ഥാനമാക്കിയ AI പഠനസഹായത്തോടെ നിങ്ങളുടെ ചോദ്യം അന്വേഷിക്കൂ.",
    privacy:
      "അക്കൗണ്ട് ആവശ്യമില്ല. അംഗീകരിച്ച ഉറവിടങ്ങൾ കണ്ടെത്തിയശേഷം മറുപടി സൃഷ്ടിക്കാൻ നിങ്ങളുടെ ചോദ്യവും ബന്ധപ്പെട്ട സംഭാഷണവും ക്രമീകരിച്ച AI ദാതാവിന് അയയ്ക്കും. GITA സംഭാഷണവാചകം സൂക്ഷിക്കില്ല; ഇത് ഈ ടാബിന്റെ session storage-ൽ തുടരും. എപ്പോൾ വേണമെങ്കിലും മായ്ക്കാം.",
    sourceRule:
      "നിങ്ങൾ തിരഞ്ഞെടുത്ത ഭാഷയിൽ അംഗീകരിച്ചും പ്രസിദ്ധീകരിച്ചും ഉള്ള ഉറവിടങ്ങൾ ലഭ്യമെങ്കിൽ മാത്രമേ മറുപടി സൃഷ്ടിക്കൂ. സംസ്കൃതം, പരിശോധിച്ച വിവർത്തനം, എഡിറ്റോറിയൽ വിശദീകരണം എന്നിവ വേർതിരിച്ച് തിരിച്ചറിയിക്കും; മറ്റൊരു ഭാഷ പകരമായി ഉപയോഗിക്കില്ല.",
    questionLabel: "നിങ്ങളുടെ ചോദ്യം",
    placeholder: "പ്രസിദ്ധീകരിച്ച ശ്ലോകം, അധ്യായം, ഉപദേശം എന്നിവയെക്കുറിച്ച് ചോദിക്കൂ…",
    send: "ചോദിക്കൂ",
    sending: "അംഗീകരിച്ച ഉറവിടങ്ങൾ പരിശോധിക്കുന്നു…",
    clear: "സംഭാഷണം മായ്ക്കുക",
    suggestions: "വഴികാട്ടുന്ന ചോദ്യങ്ങൾ",
    suggestionVerse:
      "ഈ ഭാഷയിൽ പ്രസിദ്ധീകരിച്ച ഉറവിടങ്ങൾ ഉപയോഗിച്ച് ഒരു ശ്ലോകം മനസ്സിലാക്കാൻ സഹായിക്കൂ.",
    suggestionChapter: "ഈ ചോദ്യത്തിന് അംഗീകരിച്ച ഏത് അധ്യായസന്ദർഭമാണ് ലഭ്യമായത്?",
    suggestionReflection:
      "പ്രസിദ്ധീകരിച്ച ഉറവിടങ്ങളെ മാത്രം അടിസ്ഥാനമാക്കി ഒരു ചിന്താചോദ്യം നൽകൂ.",
    emptyTitle: "ഒരു ചോദ്യത്തിലോ ശ്ലോകത്തിലോ തുടങ്ങൂ",
    emptyBody:
      "ഒരു നിർദേശം തിരഞ്ഞെടുക്കുകയോ ഒരു പരാമർശത്തെക്കുറിച്ച് ചോദിക്കുകയോ ചെയ്യൂ. പരിശോധിച്ച ഉള്ളടക്കം ലഭ്യമല്ലെങ്കിൽ സഹായി അത് വ്യക്തമാക്കും.",
    aiLabel: "AI സൃഷ്ടിച്ച പഠനസഹായി · വേദഗ്രന്ഥമോ മതാധികാരമോ അല്ല",
    citations: "ഉദ്ധരിച്ച ഉറവിടങ്ങൾ",
    sourceInfo: "പ്രസിദ്ധീകരിച്ച ഉറവിടവും അതിന്റെ വിവരങ്ങളും",
    openReference: "ഉദ്ധരിച്ച ഉള്ളടക്കം തുറക്കുക",
    sourceRecord: "ഉറവിട രേഖ തുറക്കുക",
    licenseTerms: "ലൈസൻസ് നിബന്ധനകൾ കാണുക",
    kindTranslation: "അംഗീകരിച്ച വിവർത്തനം",
    kindExplanation: "പ്രസിദ്ധീകരിച്ച വിശദീകരണം",
    kindWordMeaning: "പ്രസിദ്ധീകരിച്ച പദാർത്ഥങ്ങൾ",
    kindSanskrit: "പരിശോധിച്ച സംസ്കൃത പാഠം",
    kindChapter: "പ്രസിദ്ധീകരിച്ച അധ്യായസന്ദർഭം",
    kindWisdom: "പ്രസിദ്ധീകരിച്ച ജ്ഞാന ഉള്ളടക്കം",
    reflectionTitle: "സ്വകാര്യ ചിന്ത",
    reflectionHelp:
      "ഈ കുറിപ്പ് ഈ ഉപകരണത്തിലെ ബ്രൗസറിൽ മാത്രം സൂക്ഷിക്കും. നിങ്ങളുടെ ചോദ്യത്തോടൊപ്പം അയയ്ക്കില്ല.",
    reflectionPlaceholder: "പിന്നീട് ഓർക്കാൻ ഒരു ചിന്ത എഴുതൂ…",
    saveReflection: "ഈ ഉപകരണത്തിൽ ചിന്ത സൂക്ഷിക്കുക",
    reflectionSaved: "ചിന്ത ഈ ഉപകരണത്തിൽ സൂക്ഷിച്ചു.",
    deleteReflection: "സൂക്ഷിച്ച ചിന്ത മായ്ക്കുക",
    reflectionDeleted: "ചിന്ത ഈ ഉപകരണത്തിൽ നിന്ന് നീക്കി.",
    reflectionFailed: "ഈ ഉപകരണത്തിൽ ചിന്ത പുതുക്കാനായില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.",
    statusChecking: "സഹായി ലഭ്യമാണോ എന്ന് പരിശോധിക്കുന്നു…",
    statusUnavailable: "സഹായി ഇപ്പോൾ ക്രമീകരിച്ചിട്ടില്ല.",
    errorEvidence:
      "തിരഞ്ഞെടുത്ത ഭാഷയിൽ ഈ ചോദ്യത്തിന് അംഗീകരിച്ച ഉറവിടവിവരം ലഭ്യമല്ല. മറ്റൊരു ഭാഷയിലേക്ക് മാറിയിട്ടില്ല. പ്രസിദ്ധീകരിച്ച ശ്ലോകമോ മറ്റൊരു ചോദ്യമോ ശ്രമിക്കൂ.",
    errorRateLimit:
      "അജ്ഞാത സഹായി ഉപയോഗപരിധി എത്തി. കുറച്ചുസമയത്തിന് ശേഷം വീണ്ടും ശ്രമിക്കൂ.",
    errorProvider:
      "AI സേവനം തിരക്കിലാണ് അല്ലെങ്കിൽ ലഭ്യമല്ല. നിങ്ങളുടെ ചോദ്യം സെർവറിൽ സൂക്ഷിച്ചിട്ടില്ല; കുറച്ചുസമയത്തിന് ശേഷം ശ്രമിക്കൂ.",
    errorUnverified:
      "സൃഷ്ടിച്ച മറുപടി അതിന്റെ അവലംബങ്ങളാൽ പരിശോധിക്കാനായില്ല. അത് കാണിച്ചില്ല; വീണ്ടും ശ്രമിക്കുകയോ പ്രസിദ്ധീകരിച്ച ഉറവിടം തുറക്കുകയോ ചെയ്യൂ.",
    errorGeneric: "സഹായിക്ക് ഈ അഭ്യർത്ഥന പൂർത്തിയാക്കാനായില്ല. വീണ്ടും ശ്രമിക്കൂ.",
    referenceContext: "ശ്ലോകസന്ദർഭം",
    removeReference: "ശ്ലോകസന്ദർഭം നീക്കുക",
  },
};

export function assistantText(locale: Locale, key: AssistantKey): string {
  return dictionaries[locale][key];
}
