import webpush from 'web-push';

// Genera el par de llaves VAPID de los avisos de la app. Se genera UNA vez y se guarda en Railway: si se cambian,
// cada aparato deja de recibir avisos hasta que vuelva a abrir la app (PushSync lo suscribe con las nuevas).
const { publicKey, privateKey } = webpush.generateVAPIDKeys();
console.log(`VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}`);
