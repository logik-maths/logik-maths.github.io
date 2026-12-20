/* Logik : connexion et lecture d'un espace élève chiffré (même calcul que tools/logik.mjs) */
const Logik = (() => {
  const ITER = 150000;
  const enc = new TextEncoder();
  const hex = b => Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const cle = (email, code) => String(email).trim().toLowerCase() + ':' + String(code).trim();
  const hash = async k => hex(await crypto.subtle.digest('SHA-256', enc.encode(k)));
  const lire = async k => {
    const h = await hash(k);
    const r = await fetch('espaces/' + h + '.json?t=' + Date.now(), { cache: 'no-store' });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('reseau');
    const box = await r.json();
    const base = await crypto.subtle.importKey('raw', enc.encode(k), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc.encode('logik:' + h), iterations: ITER, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const txt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(box.iv) }, key, b64(box.ct));
    return JSON.parse(new TextDecoder().decode(txt));
  };
  const store = {
    get: () => { try { return localStorage.getItem('logik-cle'); } catch (e) { return null; } },
    set: k => { try { localStorage.setItem('logik-cle', k); } catch (e) {} },
    del: () => { try { localStorage.removeItem('logik-cle'); } catch (e) {} }
  };
  return { cle, hash, lire, store };
})();
