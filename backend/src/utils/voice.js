import { LANG_CODES } from './languages.js';

/**
 * Voice narration templates used when a service has no custom translation.
 * English includes the full description; other languages use a clear,
 * localized explanation with name, duration and price.
 */
export function generateVoiceText(service, lang = 'en') {
  const name = service.name || 'AarogyaNest service';
  const duration = service.duration || '60 min';
  const price = Number(service.price) || 0;

  switch (lang) {
    case 'ta':
      return `${name}. ${service.ta || ''} ${duration} neram. Price ${price} rubai. Payirchi petra staff veettil varuvar, service mudinjadhum kudumbathukku thelivana vivaram tharuvar.`;
    case 'ml':
      return `${name} service. Samayam ${duration} aanu. Price ${price} roopa. Parishilicha staff veettil varum, service kazhinjathinu shesham kudumbathinu vyakthamaya vivaram nalukum.`;
    case 'kn':
      return `${name} service. Samaya ${duration}. Price ${price} rupayi. Tarabethi padeda staff manege bandu service maduthare, service mugidha mele kutumbakke spashta mahithi koduthare.`;
    case 'te':
      return `${name} service. Samayam ${duration}. Price ${price} rupayalu. Training pondina staff intiki vachi service chestharu, service ayyaka kutumbaniki clear ga vivaram cheptharu.`;
    case 'hi':
      return `${name} service. Samay ${duration} hai. Price ${price} rupaye. Trained staff aapke ghar aayenge, service ke baad parivaar ko saaf jaankari denge.`;
    case 'en':
    default:
      return `${name}. ${service.description || ''} Duration is ${duration}, and the price is ${price} rupees. Our trained staff will visit your home and give a clear update after the visit.`
        .replace(/\s+/g, ' ')
        .trim();
  }
}

/** Build a full { lang: text } map for a service. */
export function generateVoiceMap(service, overrides = {}) {
  const out = {};
  for (const code of LANG_CODES) {
    const custom = overrides[code];
    out[code] = typeof custom === 'string' && custom.trim() ? custom.trim() : generateVoiceText(service, code);
  }
  return out;
}
