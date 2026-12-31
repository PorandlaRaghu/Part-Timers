"""Multilingual language and script detection for Part-Timers.

Supports:
- English (en)
- Telugu (te) — native Telugu script and Romanized/Tenglish
- Hindi (hi) — native Devanagari script and Romanized/Hinglish
- Tamil (ta) — native Tamil script and common Romanized markers
- Kannada (kn) — native Kannada script and common Romanized markers
"""

from __future__ import annotations

import re
from dataclasses import dataclass, asdict
from typing import Dict, Any, List, Tuple


# Unicode ranges for Indic scripts
_SCRIPT_RANGES: Dict[str, Tuple[int, int]] = {
    "telugu": (0x0C00, 0x0C7F),
    "devanagari": (0x0900, 0x097F),
    "tamil": (0x0B80, 0x0BFF),
    "kannada": (0x0C80, 0x0CFF),
}

# Romanized keyword markers (lowercase tokens/phrases)
_TENGLISH_MARKERS = {
    "naaku", "naku", "kavali", "kaavali", "chupinchu", "cheyandi", "cheyyi",
    "pampu", "vachindi", "vellali", "ekkadiki", "ekkada", "entha", "ento",
    "tinnanu", "tinali", "bhojanam", "order", "daggara", "lo", "nunchi",
    "ki", "kooda", "ledu", "undi", "unnayi", "bagundi", "tvaraga", "manchi",
    "dabbulu", "sampaadana", "samayamu", "bike", "auto", "car",
}
_TENGLISH_STRONG = {
    "naaku", "naku", "kavali", "kaavali", "chupinchu", "cheyandi", "cheyyi",
    "vellali", "ekkadiki", "ekkada", "entha", "daggara", "nunchi", "tinali",
    "bhojanam", "tvaraga", "unnayi", "bagundi", "dabbulu", "sampaadana",
}

_HINGLISH_MARKERS = {
    "mujhe", "chahiye", "chaiye", "karo", "karna", "dikhao", "batao", "bhejo",
    "jaana", "jana", "kahan", "kitna", "kitne", "paas", "wala", "wali", "ke",
    "liye", "se", "tak", "hai", "hain", "nahi", "mera", "mere", "meri",
    "aaj", "abhi", "jaldi", "achha", "khana", "mangwana", "bhaiya", "kamai",
    "paise", "order", "bulao", "chalao", "gaadi", "station",
}
_HINGLISH_STRONG = {
    "mujhe", "chahiye", "chaiye", "dikhao", "batao", "bhejo", "jaana",
    "kahan", "kitna", "kitne", "paas", "mangwana", "kamai", "bulao",
    "gaadi", "liye", "nahi", "abhi", "jaldi", "achha", "khana",
}

_TANGLISH_STRONG = {
    "enakku", "venum", "kaattu", "poganum", "engae", "evalo", "irukku",
    "kudunga", "saapadu", "vandi", "sollunga", "pannunga",
}

_KANGLISH_STRONG = {
    "nanage", "beku", "torisi", "hogbeku", "yelli", "eshtu", "ide",
    "kodi", "oota", "gaadi", "maadi", "heli",
}

# Localized response templates
RESPONSE_TEMPLATES: Dict[str, Dict[str, str]] = {
    "en": {
        "greeting": "Hi! I'm Part-Timers Assistant. How can I help you today?",
        "confirm_required": "Please confirm the booking details below before I place the order.",
        "missing_info": "To proceed, I need a bit more information: {fields}.",
        "sandbox_note": "Running in intelligent sandbox mode (no live LLM key configured).",
        "no_results": "I couldn't find matching results right now.",
        "fare_summary": "Estimated fare for {service} ({distance} km, ~{eta} min): ₹{fare}.",
        "booking_confirmed": "Your {service} booking (#{code}) is confirmed! Assigning the nearest partner.",
        "worker_greeting": "Hi partner! I can help with nearby orders, routes, earnings, and incentives.",
        "admin_greeting": "Hello Admin. Ask me about today's metrics, bookings, workers, demand, or complaints.",
        "error_generic": "Something went wrong while processing your request. Please try again.",
        "permission_denied": "You do not have permission to access this information.",
    },
    "te": {
        "greeting": "నమస్కారం! నేను Part-Timers Assistant. మీకు ఈరోజు ఎలా సహాయం చేయగలను?",
        "confirm_required": "దయచేసి ఆర్డర్ చేయడానికి ముందు కింది బుకింగ్ వివరాలను నిర్ధారించండి.",
        "missing_info": "ముందుకు వెళ్లడానికి ఈ వివరాలు అవసరం: {fields}.",
        "sandbox_note": "ఇది ఇంటెలిజెంట్ శాండ్‌బాక్స్ మోడ్‌లో నడుస్తోంది (లైవ్ LLM కీ లేదు).",
        "no_results": "ప్రస్తుతం సరైన ఫలితాలు దొరకలేదు.",
        "fare_summary": "{service} కోసం అంచనా ఛార్జీ ({distance} కి.మీ, ~{eta} ని.): ₹{fare}.",
        "booking_confirmed": "మీ {service} బుకింగ్ (#{code}) నిర్ధారించబడింది! సమీప భాగస్వామిని కేటాయిస్తున్నాము.",
        "worker_greeting": "హలో పార్ట్నర్! సమీప ఆర్డర్లు, రూట్లు, సంపాదన మరియు ఇన్సెంటివ్‌లలో నేను సహాయం చేస్తాను.",
        "admin_greeting": "నమస్కారం అడ్మిన్. ఈరోజు మెట్రిక్స్, బుకింగ్‌లు, వర్కర్లు లేదా ఫిర్యాదుల గురించి అడగండి.",
        "error_generic": "మీ అభ్యర్థనను ప్రాసెస్ చేయడంలో లోపం జరిగింది. దయచేసి మళ్లీ ప్రయత్నించండి.",
        "permission_denied": "ఈ సమాచారాన్ని చూడడానికి మీకు అనుమతి లేదు.",
    },
    "te-Latn": {
        "greeting": "Namaskaram! Nenu Part-Timers Assistant. Meeku ee roju ela help cheyagalanu?",
        "confirm_required": "Dayachesi order place cheyyadaniki mundu ee booking details confirm cheyandi.",
        "missing_info": "Munduku velladaniki ee details kavali: {fields}.",
        "sandbox_note": "Idi intelligent sandbox mode lo nadustondi (live LLM key ledu).",
        "no_results": "Prastutam matching results dorakaledu.",
        "fare_summary": "{service} kosam estimate fare ({distance} km, ~{eta} min): ₹{fare}.",
        "booking_confirmed": "Mee {service} booking (#{code}) confirm ayyindi! Nearest partner ni assign chestunnam.",
        "worker_greeting": "Hello partner! Nearby orders, routes, earnings, mariyu incentives lo help chestanu.",
        "admin_greeting": "Namaskaram Admin. Today metrics, bookings, workers, demand gurinchi adagandi.",
        "error_generic": "Mee request process cheyyadamlo error vachindi. Malli try cheyandi.",
        "permission_denied": "Ee information choodadaniki meeku permission ledu.",
    },
    "hi": {
        "greeting": "नमस्ते! मैं Part-Timers Assistant हूँ। आज मैं आपकी कैसे मदद कर सकता हूँ?",
        "confirm_required": "कृपया ऑर्डर करने से पहले नीचे दिए गए बुकिंग विवरण की पुष्टि करें।",
        "missing_info": "आगे बढ़ने के लिए मुझे यह जानकारी चाहिए: {fields}।",
        "sandbox_note": "इंटेलिजेंट सैंडबॉक्स मोड में चल रहा है (लाइव LLM कुंजी कॉन्फ़िगर नहीं है)।",
        "no_results": "अभी कोई मिलते-जुलते परिणाम नहीं मिले।",
        "fare_summary": "{service} का अनुमानित किराया ({distance} किमी, ~{eta} मिनट): ₹{fare}।",
        "booking_confirmed": "आपकी {service} बुकिंग (#{code}) कन्फर्म हो गई है! निकटतम पार्टनर को असाइन किया जा रहा है।",
        "worker_greeting": "नमस्ते पार्टनर! मैं पास के ऑर्डर, रूट, कमाई और इंसेंटिव में आपकी मदद कर सकता हूँ।",
        "admin_greeting": "नमस्ते एडमिन। आज के आंकड़े, बुकिंग, वर्कर, डिमांड या शिकायतों के बारे में पूछें।",
        "error_generic": "आपका अनुरोध प्रोसेस करने में समस्या आई। कृपया फिर से प्रयास करें।",
        "permission_denied": "आपको इस जानकारी को देखने की अनुमति नहीं है।",
    },
    "hi-Latn": {
        "greeting": "Namaste! Main Part-Timers Assistant hoon. Aaj main aapki kaise madad kar sakta hoon?",
        "confirm_required": "Kripya order place karne se pehle neeche diye booking details confirm karein.",
        "missing_info": "Aage badhne ke liye mujhe yeh details chahiye: {fields}.",
        "sandbox_note": "Intelligent sandbox mode mein chal raha hai (live LLM key configured nahi hai).",
        "no_results": "Abhi koi matching results nahi mile.",
        "fare_summary": "{service} ka estimated fare ({distance} km, ~{eta} min): ₹{fare}.",
        "booking_confirmed": "Aapki {service} booking (#{code}) confirm ho gayi! Nearest partner assign ho raha hai.",
        "worker_greeting": "Hello partner! Nearby orders, routes, earnings aur incentives mein madad kar sakta hoon.",
        "admin_greeting": "Namaste Admin. Aaj ke metrics, bookings, workers, demand ya complaints ke baare mein poochein.",
        "error_generic": "Request process karne mein dikkat aayi. Kripya dobara try karein.",
        "permission_denied": "Aapko is information ka access nahi hai.",
    },
    "ta": {
        "greeting": "வணக்கம்! நான் Part-Timers Assistant. இன்று உங்களுக்கு எப்படி உதவ முடியும்?",
        "confirm_required": "ஆர்டர் செய்வதற்கு முன் கீழே உள்ள முன்பதிவு விவரங்களை உறுதிப்படுத்தவும்.",
        "missing_info": "தொடர இந்த விவரங்கள் தேவை: {fields}.",
        "sandbox_note": "இன்டெலிஜென்ட் சாண்ட்பாக்ஸ் பயன்முறையில் இயங்குகிறது.",
        "no_results": "தற்போது பொருத்தமான முடிவுகள் எதுவும் கிடைக்கவில்லை.",
        "fare_summary": "{service} மதிப்பிடப்பட்ட கட்டணம் ({distance} கி.மீ, ~{eta} நிமி): ₹{fare}.",
        "booking_confirmed": "உங்கள் {service} முன்பதிவு (#{code}) உறுதி செய்யப்பட்டது!",
        "worker_greeting": "வணக்கம் பார்ட்னர்! அருகிலுள்ள ஆர்டர்கள், வழிகள், வருமானம் பற்றி கேளுங்கள்.",
        "admin_greeting": "வணக்கம் அட்மின். இன்றைய புள்ளிவிவரங்கள் பற்றி கேளுங்கள்.",
        "error_generic": "பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.",
        "permission_denied": "இந்த தகவலை அணுக உங்களுக்கு அனுமதி இல்லை.",
    },
    "kn": {
        "greeting": "ನಮಸ್ಕಾರ! ನಾನು Part-Timers Assistant. ಇಂದು ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?",
        "confirm_required": "ಆರ್ಡರ್ ಮಾಡುವ ಮೊದಲು ದಯವಿಟ್ಟು ಕೆಳಗಿನ ಬುಕಿಂಗ್ ವಿವರಗಳನ್ನು ದೃಢೀಕರಿಸಿ.",
        "missing_info": "ಮುಂದುವರಿಯಲು ಈ ವಿವರಗಳು ಬೇಕಾಗುತ್ತವೆ: {fields}.",
        "sandbox_note": "ಇಂಟೆಲಿಜೆಂಟ್ ಸ್ಯಾಂಡ್‌ಬಾಕ್ಸ್ ಮೋಡ್‌ನಲ್ಲಿ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತಿದೆ.",
        "no_results": "ಪ್ರಸ್ತುತ ಯಾವುದೇ ಹೊಂದಾಣಿಕೆಯ ಫಲಿತಾಂಶಗಳು ಕಂಡುಬಂದಿಲ್ಲ.",
        "fare_summary": "{service} ಅಂದಾಜು ದರ ({distance} ಕಿ.ಮೀ, ~{eta} ನಿ.): ₹{fare}.",
        "booking_confirmed": "ನಿಮ್ಮ {service} ಬುಕಿಂಗ್ (#{code}) ದೃಢೀಕರಿಸಲಾಗಿದೆ!",
        "worker_greeting": "ನಮಸ್ಕಾರ ಪಾರ್ಟ್ನರ್! ಸಮೀಪದ ಆರ್ಡರ್‌ಗಳು, ಮಾರ್ಗಗಳು, ಗಳಿಕೆ ಬಗ್ಗೆ ಕೇಳಿ.",
        "admin_greeting": "ನಮಸ್ಕಾರ ಅಡ್ಮಿನ್. ಇಂದಿನ ಮೆಟ್ರಿಕ್‌ಗಳ ಬಗ್ಗೆ ಕೇಳಿ.",
        "error_generic": "ದೋಷ ಸಂಭವಿಸಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        "permission_denied": "ಈ ಮಾಹಿತಿಯನ್ನು ಪ್ರವೇಶಿಸಲು ನಿಮಗೆ ಅನುಮತಿ ಇಲ್ಲ.",
    },
}

LANGUAGE_NAMES = {
    "en": "English",
    "te": "Telugu",
    "hi": "Hindi",
    "ta": "Tamil",
    "kn": "Kannada",
}


@dataclass
class LanguageDetectionResult:
    language_code: str        # en, te, hi, ta, kn
    language_name: str        # English, Telugu, Hindi, Tamil, Kannada
    script: str               # latin, telugu, devanagari, tamil, kannada
    is_romanized: bool        # True for Tenglish / Hinglish / Tanglish / Kanglish
    confidence: float         # 0.0 - 1.0
    matched_markers: List[str]
    template_key: str         # en, te, te-Latn, hi, hi-Latn, ta, kn

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def _count_script_chars(text: str) -> Dict[str, int]:
    counts: Dict[str, int] = {name: 0 for name in _SCRIPT_RANGES}
    counts["latin"] = 0
    for ch in text:
        cp = ord(ch)
        if ("a" <= ch.lower() <= "z"):
            counts["latin"] += 1
            continue
        for name, (start, end) in _SCRIPT_RANGES.items():
            if start <= cp <= end:
                counts[name] += 1
                break
    return counts


def detect_language(text: str, preferred_language: str | None = None) -> LanguageDetectionResult:
    """Detect language, script, Romanized code-mixing, and confidence."""
    cleaned = (text or "").strip()
    if not cleaned:
        code = preferred_language if preferred_language in LANGUAGE_NAMES else "en"
        return LanguageDetectionResult(
            language_code=code,
            language_name=LANGUAGE_NAMES.get(code, "English"),
            script="latin",
            is_romanized=False,
            confidence=0.5,
            matched_markers=[],
            template_key=code if code in RESPONSE_TEMPLATES else "en",
        )

    counts = _count_script_chars(cleaned)
    total_alpha = sum(counts.values())

    # 1. Native Indic script check
    for script_name, lang_code in [
        ("telugu", "te"),
        ("devanagari", "hi"),
        ("tamil", "ta"),
        ("kannada", "kn"),
    ]:
        sc = counts.get(script_name, 0)
        if sc >= 2 and (total_alpha == 0 or sc / max(total_alpha, 1) >= 0.15):
            conf = min(0.99, 0.72 + (sc / max(total_alpha, 1)) * 0.27)
            return LanguageDetectionResult(
                language_code=lang_code,
                language_name=LANGUAGE_NAMES[lang_code],
                script=script_name,
                is_romanized=False,
                confidence=round(conf, 2),
                matched_markers=[f"script:{script_name}"],
                template_key=lang_code,
            )

    # 2. Romanized / code-mixed Indic detection
    tokens = re.findall(r"[a-zA-Z]+", cleaned.lower())
    token_set = set(tokens)

    te_strong = sorted(token_set & _TENGLISH_STRONG)
    te_all = sorted(token_set & _TENGLISH_MARKERS)
    hi_strong = sorted(token_set & _HINGLISH_STRONG)
    hi_all = sorted(token_set & _HINGLISH_MARKERS)
    ta_strong = sorted(token_set & _TANGLISH_STRONG)
    kn_strong = sorted(token_set & _KANGLISH_STRONG)

    scores: List[Tuple[str, float, List[str], str]] = []
    if te_strong:
        scores.append(("te", len(te_strong) * 2.0 + (len(te_all) - len(te_strong)) * 0.5, te_all, "te-Latn"))
    if hi_strong:
        scores.append(("hi", len(hi_strong) * 2.0 + (len(hi_all) - len(hi_strong)) * 0.5, hi_all, "hi-Latn"))
    if ta_strong:
        scores.append(("ta", len(ta_strong) * 2.0, ta_strong, "ta"))
    if kn_strong:
        scores.append(("kn", len(kn_strong) * 2.0, kn_strong, "kn"))

    if scores:
        scores.sort(key=lambda x: x[1], reverse=True)
        best_code, best_score, markers, tpl_key = scores[0]
        if best_score >= 2.0:
            ratio = min(1.0, best_score / max(len(tokens), 1))
            conf = min(0.95, max(0.62, 0.58 + ratio * 0.35 + min(len(markers), 4) * 0.04))
            return LanguageDetectionResult(
                language_code=best_code,
                language_name=LANGUAGE_NAMES[best_code],
                script="latin",
                is_romanized=True,
                confidence=round(conf, 2),
                matched_markers=markers[:8],
                template_key=tpl_key,
            )

    # 3. Default English (or respect explicit hint if weak text)
    if preferred_language in ("te", "hi", "ta", "kn") and len(tokens) <= 2:
        return LanguageDetectionResult(
            language_code=preferred_language,
            language_name=LANGUAGE_NAMES[preferred_language],
            script="latin",
            is_romanized=True,
            confidence=0.55,
            matched_markers=["preferred_language_hint"],
            template_key=f"{preferred_language}-Latn"
            if f"{preferred_language}-Latn" in RESPONSE_TEMPLATES
            else preferred_language,
        )

    return LanguageDetectionResult(
        language_code="en",
        language_name="English",
        script="latin",
        is_romanized=False,
        confidence=0.92 if total_alpha > 0 else 0.5,
        matched_markers=[],
        template_key="en",
    )


def get_template(template_key: str, key: str, **kwargs: Any) -> str:
    """Return a localized response string formatted with kwargs."""
    bundle = RESPONSE_TEMPLATES.get(template_key) or RESPONSE_TEMPLATES["en"]
    text = bundle.get(key) or RESPONSE_TEMPLATES["en"].get(key, "")
    if kwargs:
        try:
            return text.format(**kwargs)
        except Exception:
            return text
    return text
