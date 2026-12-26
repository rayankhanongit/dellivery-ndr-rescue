// Columns are English, Hinglish, Hindi and Tamil. Only trusted templates reach customers.
export const languages = ["en", "hinglish", "hi", "ta"];
const phrases = {
  CUSTOMER_NOT_REACHABLE: [
    "We missed you. When should we try again?",
    "Aapse baat nahi hui. Kab dobara aayein?",
    "आपसे संपर्क नहीं हुआ। दोबारा कब आएँ?",
    "உங்களைத் தொடர்பு கொள்ள முடியவில்லை. மீண்டும் எப்போது வரலாம்?",
  ],
  FUTURE_DELIVERY_REQUESTED: [
    "Which day and slot would suit you?",
    "Kaunsa din aur time theek rahega?",
    "कौन सा दिन और समय ठीक रहेगा?",
    "எந்த நாளும் நேரமும் உங்களுக்கு வசதி?",
  ],
  ADDRESS_ISSUE: [
    "We couldn’t locate your address.",
    "Aapka pata nahi mila.",
    "आपका पता नहीं मिला।",
    "உங்கள் முகவரி கிடைக்கவில்லை.",
  ],
  CUSTOMER_REFUSED: [
    "The delivery was declined. Do you want another attempt or a return?",
    "Delivery mana hui thi. Dobara bhejein ya wapas karein?",
    "डिलीवरी मना की गई थी। दोबारा भेजें या वापस करें?",
    "டெலிவரி மறுக்கப்பட்டது. மீண்டும் அனுப்பவா அல்லது திருப்பி அனுப்பவா?",
  ],
  COD_NOT_READY: [
    "Cash unavailable? Would you like a payment link or a new slot?",
    "Cash nahi tha? Payment link chahiye ya naya slot?",
    "नकद नहीं था? भुगतान लिंक चाहिए या नया समय?",
    "பணம் இல்லையா? கட்டண இணைப்பு வேண்டுமா அல்லது புதிய நேரமா?",
  ],
  NOT_ORDERED: [
    "Did someone at home order this, or should we return it?",
    "Ghar mein kisi ne order kiya ya wapas karein?",
    "घर में किसी ने मंगाया है या वापस करें?",
    "வீட்டில் யாராவது ஆர்டர் செய்தார்களா அல்லது திருப்பி அனுப்பவா?",
  ],
  address: [
    "Send the house number, street, nearby landmark and six-digit PIN.",
    "House number, gali, landmark aur 6 digit PIN bhejein.",
    "मकान नंबर, गली, पास की निशानी और छह अंकों का पिन भेजें।",
    "வீட்டு எண், தெரு, அருகிலுள்ள அடையாளம் மற்றும் ஆறு இலக்க அஞ்சல் குறியீட்டை அனுப்புங்கள்.",
  ],
  pin: [
    "Please check your PIN and send six digits.",
    "PIN check karke 6 digits bhejein.",
    "पिन जाँचकर छह अंक भेजें।",
    "அஞ்சல் குறியீட்டைச் சரிபார்த்து ஆறு இலக்கங்களை அனுப்பவும்.",
  ],
  unserved: [
    "This PIN is outside the delivery area. Send another local PIN.",
    "Is PIN par delivery nahi hai. Doosra local PIN bhejein.",
    "इस पिन पर सेवा नहीं है। दूसरा स्थानीय पिन भेजें।",
    "இந்தப் பகுதியில் சேவை இல்லை. வேறு உள்ளூர் அஞ்சல் குறியீட்டை அனுப்பவும்.",
  ],
  slot: [
    "Choose today through the next three days, except Sundays. Morning, afternoon or evening?",
    "Aaj se agle 3 din tak, Sunday chhod kar. Subah, dopahar ya shaam?",
    "आज से अगले तीन दिन तक, रविवार छोड़कर। सुबह, दोपहर या शाम?",
    "இன்று முதல் அடுத்த மூன்று நாட்களுக்குள் ஞாயிறு தவிர, காலை, மதியம் அல்லது மாலை?",
  ],
  invalid: [
    "That slot is unavailable.",
    "Yeh slot nahi milega.",
    "यह समय उपलब्ध नहीं है।",
    "அந்த நேரம் கிடைக்கவில்லை.",
  ],
  confirm: [
    "Reply YES to confirm or send a correction.",
    "Confirm karne ke liye haan likhein ya correction bhejein.",
    "पुष्टि के लिए हाँ लिखें या सुधार भेजें।",
    "உறுதிப்படுத்த ஆம் அல்லது திருத்தம் அனுப்பவும்.",
  ],
  reattempt: [
    "Retry delivery",
    "Dobara delivery",
    "दोबारा डिलीवरी",
    "மீண்டும் டெலிவரி",
  ],
  morning: ["morning", "subah", "सुबह", "காலை"],
  afternoon: ["afternoon", "dopahar", "दोपहर", "மதியம்"],
  evening: ["evening", "shaam", "शाम", "மாலை"],
  address_update: [
    "Update address",
    "Pata badlein",
    "पता बदलें",
    "முகவரியை மாற்றவும்",
  ],
  prepaid: [
    "Switch from COD to prepaid and request a payment link?",
    "COD se online payment link par switch karein?",
    "नकद की जगह ऑनलाइन भुगतान लिंक भेजें?",
    "பணத்திற்கு பதிலாக ஆன்லைன் கட்டண இணைப்பு வேண்டுமா?",
  ],
  rto: [
    "Return the order to the sender?",
    "Order wapas bhejein?",
    "ऑर्डर वापस भेजें?",
    "ஆர்டரைத் திருப்பி அனுப்பவா?",
  ],
  done: [
    "Confirmed. Thank you!",
    "Confirm ho gaya. Dhanyavaad!",
    "पुष्टि हो गई। धन्यवाद!",
    "உறுதி செய்யப்பட்டது. நன்றி!",
  ],
  opt_out: [
    "You’re opted out. No more messages.",
    "Messages band kar diye hain.",
    "संदेश बंद कर दिए गए हैं।",
    "இனி செய்திகள் வராது.",
  ],
  close_politely: [
    "Sorry for the trouble. I’ll close here. Our support team can help.",
    "Pareshani ke liye maaf karein. Chat band kar raha hoon. Support se baat kar sakte hain.",
    "असुविधा के लिए क्षमा करें। बातचीत यहीं समाप्त है। सहायता टीम से संपर्क कर सकते हैं।",
    "சிரமத்திற்கு மன்னிக்கவும். இத்துடன் முடிக்கிறேன். உதவிக் குழுவை அணுகலாம்.",
  ],
  redirect: [
    "I can help with delivery only. Retry, change address or return?",
    "Sirf delivery mein madad kar sakta hoon. Dobara bhejein, pata badlein ya return?",
    "मैं डिलीवरी में मदद कर सकता हूँ। दोबारा भेजें, पता बदलें या वापस करें?",
    "டெலிவரிக்கு உதவ முடியும். மீண்டும் அனுப்பவா, முகவரி மாற்றவா அல்லது திருப்பி அனுப்பவா?",
  ],
  no_promise: [
    "I can’t promise refunds, discounts or free shipping. Retry or return?",
    "Refund, discount ya free delivery ka vaada nahi kar sakta. Retry ya return?",
    "रिफंड, छूट या मुफ्त डिलीवरी का वादा नहीं कर सकता। दोबारा भेजें या वापस करें?",
    "பணம் திரும்ப, தள்ளுபடி அல்லது இலவச டெலிவரி உறுதி செய்ய முடியாது. மீண்டும் அனுப்பவா அல்லது திருப்பி அனுப்பவா?",
  ],
  reminder: [
    "One reminder. Do you still need delivery?",
    "Ek reminder. Delivery abhi bhi chahiye?",
    "एक बार याद दिला रहे हैं। डिलीवरी चाहिए?",
    "ஒரு நினைவூட்டல். இன்னும் டெலிவரி வேண்டுமா?",
  ],
  human: [
    "Our team will review this.",
    "Hamari team check karegi.",
    "हमारी टीम जाँच करेगी।",
    "எங்கள் குழு சரிபார்க்கும்.",
  ],
  clarify: [
    "I haven’t changed the order. Please choose one action, or send one day and one delivery slot.",
    "Order mein koi badlav nahi hua. Ek option ya ek din aur delivery slot batayein.",
    "ऑर्डर नहीं बदला है। एक विकल्प या एक दिन और डिलीवरी का समय बताइए।",
    "ஆர்டரில் மாற்றம் இல்லை. ஒரு விருப்பம் அல்லது ஒரு நாள் மற்றும் டெலிவரி நேரத்தைக் கூறுங்கள்.",
  ],
  retry: [
    "I couldn’t verify that. Please try again.",
    "Verify nahi hua. Dobara koshish karein.",
    "जाँच पूरी नहीं हुई। फिर कोशिश करें।",
    "சரிபார்க்க முடியவில்லை. மீண்டும் முயலவும்.",
  ],
};
export function say(c, key) {
  return (phrases[key] ?? phrases.redirect)[languages.indexOf(c.lang)];
}
