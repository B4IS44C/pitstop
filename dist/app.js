// outputs/pitstop/dist/seller-earnings.js
function initSellerEarnings(call) {
  const card = document.createElement("section");
  card.className = "seller-earnings";
  card.setAttribute("aria-labelledby", "earnings-title");
  card.innerHTML = '<div class="earnings-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m4 16 6-6 4 4 6-9m-6 0h6v6"/></svg></div><div class="earnings-main"><p id="earnings-title">Ganancias en comisiones</p><strong id="earnings-total">\u2014</strong><span id="earnings-caption">Consultando tus comisiones\u2026</span></div><div class="earnings-aside"><p id="earnings-motivation">Cada venta suma.</p><button type="button" id="earnings-refresh" aria-label="Actualizar ganancias en comisiones">Actualizar <span aria-hidden="true">\u21BB</span></button></div><p id="earnings-status" role="status" aria-live="polite"></p>';
  document.querySelector("main").prepend(card);
  const $2 = (id) => card.querySelector("#" + id);
  let busy = false, started = false, last = 0, previous = null;
  async function refresh() {
    if (!started || busy || document.hidden || document.documentElement.classList.contains("calculator-locked")) return;
    busy = true;
    $2("earnings-refresh").disabled = true;
    try {
      const { data } = await call("sellerCommissions", {});
      $2("earnings-total").textContent = new Intl.NumberFormat("es-CR", { style: "currency", currency: "CRC", maximumFractionDigits: 2 }).format(data.commissionMinor / 100);
      $2("earnings-caption").textContent = data.seller;
      $2("earnings-motivation").textContent = data.count ? "\xA1Tu esfuerzo sigue sumando!" : "Tu pr\xF3xima venta comienza aqu\xED.";
      $2("earnings-status").textContent = data.missing ? "Hay " + data.missing + " ventas sin un total v\xE1lido. Solicita su revisi\xF3n al administrador; no est\xE1n incluidas en este monto." : "";
      card.dataset.incomplete = String(data.missing > 0);
      if (previous !== null && previous !== data.commissionMinor && !matchMedia("(prefers-reduced-motion: reduce)").matches) $2("earnings-total").animate([{ opacity: 0.4, transform: "translateY(4px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 300 });
      previous = data.commissionMinor;
      last = Date.now();
    } catch {
      $2("earnings-status").textContent = "No se pudo actualizar. Intenta nuevamente.";
      if (previous !== null) $2("earnings-status").textContent += " El monto mostrado corresponde a la \xFAltima consulta.";
    } finally {
      busy = false;
      $2("earnings-refresh").disabled = false;
    }
  }
  $2("earnings-refresh").onclick = refresh;
  document.addEventListener("pitstop:sale-saved", refresh);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Date.now() - last > 15e3) refresh();
  });
  window.addEventListener("focus", () => {
    if (Date.now() - last > 15e3) refresh();
  });
  setInterval(refresh, 6e4);
  return { start() {
    started = true;
    refresh();
  } };
}

// outputs/pitstop/dist/calculator-access-ui.js
async function unlockCalculator(call, auth, sdk, { endpoint = "calculatorAccess", names } = {}) {
  const panel = document.getElementById("calculator-login"), form = panel.querySelector("form"), password = panel.querySelector("input[type=password]"), remember = panel.querySelector("input[type=checkbox]"), error = panel.querySelector("[role=alert]"), button = panel.querySelector("button");
  const actor = document.createElement("select");
  actor.required = true;
  actor.setAttribute("aria-label", "Tu nombre");
  actor.append(new Option("Selecciona tu nombre", ""));
  const label = document.createElement("label");
  label.textContent = "Tu nombre";
  label.append(actor);
  password.parentNode.insertBefore(label, password.previousElementSibling);
  try {
    const people = names || (await call("ownerSellers")({ action: "list" })).data.names;
    for (const name of people) actor.add(new Option(name, name));
    try {
      actor.value = localStorage.getItem(endpoint + "-actor") || "";
    } catch {
    }
  } catch {
    error.textContent = "No se pudo cargar el equipo. Recarga la p\xE1gina.";
  }
  let expires = 0, pending;
  const lock = () => {
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    document.documentElement.classList.add("calculator-locked");
    panel.hidden = false;
    password.focus();
  };
  const accept = (data) => {
    if(data.actor){
      if(expires && document.getElementById("seller").value!==data.actor){location.reload();return}
      actor.value=data.actor
      try{localStorage.setItem(endpoint+"-actor",data.actor);localStorage.setItem("pitstop-seller",JSON.stringify({name:data.actor}))}catch{}
    }
    expires = Date.now() + data.expiresAt - data.serverNow;
    panel.hidden = true;
    document.documentElement.classList.remove("calculator-locked");
  };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    error.textContent = "";
    try {
      const { data } = await call(endpoint)({ action: "login", password: password.value, actor: actor.value });
      await sdk.setPersistence(auth, remember.checked ? sdk.browserLocalPersistence : sdk.browserSessionPersistence);
      try {
        localStorage.setItem(endpoint + "-actor", actor.value);
      } catch {
      }
      password.value = "";
      accept(data);
      pending?.();
      pending = null;
    } catch (e2) {
      error.textContent = e2.code === "functions/permission-denied" ? "Contrase\xF1a incorrecta." : e2.code === "functions/resource-exhausted" ? "Demasiados intentos. Espera 15 minutos." : "No se pudo ingresar. Revisa tu conexi\xF3n e intenta nuevamente.";
    } finally {
      button.disabled = false;
    }
  });
  const wait = () => new Promise((resolve) => {
    pending = resolve;
    lock();
  });
  try {
    const { data } = await call(endpoint)({ action: "status" });
    if (data.valid) accept(data);
    else await wait();
  } catch {
    error.textContent = "No se pudo verificar el acceso. Ingresa nuevamente.";
    await wait();
  }
  const check = () => {
    if (Date.now() >= expires) lock();
  };
  setInterval(check, 15e3);
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  return async (name, data) => {
    if (Date.now() >= expires) {
      lock();
      throw Error("Ingresa la contrase\xF1a de hoy.");
    }
    try {
      return await call(name)(data);
    } catch (e) {
      if (e.code === "functions/permission-denied") {
        const { data: status } = await call(endpoint)({ action: "status" });
        if (!status.valid) lock();
      }
      throw e;
    }
  };
}

// outputs/pitstop/dist/presence-ui.js
function initPresence(call) {
  const $2 = (id) => document.getElementById(id);
  let device;
  try {
    device = sessionStorage.getItem("pitstop-presence-device");
    if (!device) {
      device = crypto.randomUUID();
      sessionStorage.setItem("pitstop-presence-device", device);
    }
  } catch {
    device = crypto.randomUUID();
  }
  const run = crypto.randomUUID();
  let ready = false, state = { status: "offline" }, busy = false, offset = 0, reg, timer, chain = Promise.resolve();
  const box = document.createElement("section");
  box.className = "presence-panel";
  box.innerHTML = '<div><label for="seller-presence">Tu estado</label><div class="presence-select"><span class="presence-dot" aria-hidden="true"></span><select id="seller-presence" disabled><option value="offline">Offline</option><option value="online">Online</option><option value="lunch">Almuerzo</option></select></div></div><div><p id="presence-lunch" hidden></p><p id="presence-note" role="status"></p><button type="button" id="presence-notifications">Activar notificaciones</button></div><div id="presence-confirm" hidden role="alert"><strong>Hola, \xBFa\xFAn te encuentras en l\xEDnea?</strong><p id="presence-countdown"></p><button type="button" id="presence-yes">S\xED, sigo en l\xEDnea</button></div>';
  document.querySelector(".seller-panel").after(box);
  box.dataset.status = "offline";
  function draw() {
    const now = Date.now() + offset, waiting = state.status === "online" && state.dueAt && now >= state.dueAt;
    const expired = waiting && now >= state.dueAt + 3e5;
    const next = expired ? "offline" : state.status;
    $2("seller-presence").value = next;
    if (box.dataset.status !== next) {
      box.dataset.status = next;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        box.querySelector(".presence-dot").animate([{ transform: "scale(.5)" }, { transform: "scale(1.3)", offset: 0.55 }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" });
        box.querySelector(".presence-select").animate([{ transform: "translateY(2px)", opacity: 0.7 }, { transform: "translateY(0)", opacity: 1 }], { duration: 220, easing: "ease-out" });
      }
    }
    const lunch = $2("presence-lunch");
    lunch.hidden = state.status !== "lunch";
    if (!lunch.hidden) {
      const minutes = Math.max(0, Math.floor((now - state.since) / 6e4));
      lunch.textContent = "Almuerzo: " + Math.floor(minutes / 60) + " h " + minutes % 60 + " min" + (minutes > 60 ? " \xB7 Exceso: " + (minutes - 60) + " min" : " \xB7 Disponible: 1 h");
    }
    $2("presence-confirm").hidden = !waiting || expired;
    $2("presence-countdown").textContent = "Confirma para continuar en l\xEDnea.";
    if (expired) $2("presence-note").textContent = "Tu estado es Offline.";
  }
  function send(action, extra = {}) {
    const seller = $2("seller").value;
    const job = async () => {
      const { data } = await call("sellerPresence", { device, run, seller, action, ...extra });
      state = data;
      offset = data.serverNow - Date.now();
      draw();
      if (action !== "get") navigator.serviceWorker?.controller?.postMessage({ type: "presence-resolved" });
      return data;
    };
    const result = chain.then(job);
    chain = result.catch(() => {
    });
    return result;
  }
  async function change(action) {
    if (!ready) return;
    if (!$2("seller").value && action !== "offline") {
      draw();
      $2("presence-note").textContent = "Selecciona tu vendedor primero.";
      return;
    }
    try {
      await send(action);
      $2("presence-note").textContent = action === "start" ? "Al usar la app, tu estado se ha cambiado a Online." : "";
    } catch (e) {
      $2("presence-note").textContent = "No se confirm\xF3 el cambio. Revisa la conexi\xF3n.";
      draw();
    }
  }
  $2("seller-presence").onchange = () => change($2("seller-presence").value);
  $2("seller").addEventListener("change", async () => {
    await change("offline");
    await restoreNotifications();
  });
  $2("presence-yes").onclick = () => change("confirm");
  for (const id of ["product", "cost", "weight", "quote-phone", "product-url", "product-url-2"]) $2(id).addEventListener("input", () => {
    if (ready && (state.status !== "online" || Date.now() + offset >= state.dueAt + 3e5) && !busy && $2("seller").value) {
      busy = true;
      change("start").finally(() => busy = false);
    }
  });
  $2("presence-notifications").onclick = async () => {
    const button = $2("presence-notifications");
    button.disabled = true;
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) throw Error("En iPhone, agrega la calculadora a Inicio y \xE1brela desde all\xED para activar avisos.");
      if (!ready || !$2("seller").value) throw Error("Selecciona tu vendedor primero.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw Error("Permite notificaciones en los ajustes de tu navegador.");
      reg = await navigator.serviceWorker.register("./presence-sw.js");
      await navigator.serviceWorker.ready;
      const key = Uint8Array.from(atob(state.publicKey.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await send("subscribe", { subscription: sub.toJSON() });
      button.hidden = true;
      $2("presence-note").textContent = "";
    } catch (e) {
      $2("presence-note").textContent = e.message;
    } finally {
      button.disabled = false;
    }
  };
  async function restoreNotifications() {
    if (!ready || !$2("seller").value || !("Notification" in window) || window.Notification.permission !== "granted" || !navigator.serviceWorker) return;
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await send("subscribe", { subscription: subscription.toJSON() });
        $2("presence-notifications").hidden = true;
      }
    } catch {
      $2("presence-notifications").hidden = false;
    }
  }
  navigator.serviceWorker?.addEventListener("message", () => {
    if (ready) send("get").catch(() => {
    });
  });
  async function poll() {
    if (!ready) return;
    try {
      await send("get");
    } catch {
      if (document.visibilityState === "visible") $2("presence-note").textContent = "Sin conexi\xF3n: no se pudo verificar el estado.";
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") poll();
  });
  return { context: () => ({ device, run }), async prepare() {
    await send("reset");
    ready = true;
    $2("seller-presence").disabled = false;
    $2("presence-note").textContent = "";
    await restoreNotifications();
    timer = setInterval(poll, 3e4);
    setInterval(draw, 1e3);
  }, async calculated() {
    await poll();
    $2("presence-note").textContent = "";
  } };
}

// outputs/pitstop/dist/deposit.js
function depositMinor(total, currency = "CRC", percent = 20) {
  if (!Number.isSafeInteger(total) || total <= 0 || !["CRC", "USD"].includes(currency) || ![20, 30].includes(percent)) throw new Error("Adelanto inv\xE1lido");
  const n = BigInt(total) * BigInt(percent);
  return Math.min(total, Number(currency === "USD" ? (n + 50n) / 100n : (n + 9999999n) / 10000000n * 100000n));
}

// outputs/pitstop/dist/receipt-terms.js?v=20261030
function receiptTerms(q) {
  const items = q.items?.length ? q.items : [q];
  return [
    ["GARANT\xCDA POR REPUESTO", items.map((item, i) => `${q.items?.length ? i + 1 + ". " : ""}${item.product}: ${item.warranty || "Plazo no registrado; aplica la garant\xEDa legal"}.`).join("\n")],
    ["1. Plazo y comienzo", "El plazo indicado corresponde a la cotizaci\xF3n y se cuenta desde la entrega efectiva del repuesto, no desde el adelanto. Se respeta el m\xEDnimo legal de 30 d\xEDas h\xE1biles; si se ofreci\xF3 un plazo mayor, prevalece el mayor."],
    ["2. Cobertura y revisi\xF3n", "La garant\xEDa comercial cubre defectos de fabricaci\xF3n. Todos los repuestos se entregan revisados y verificados en funcionamiento por PitStop. Esta revisi\xF3n no elimina la cobertura por defectos que se manifiesten despu\xE9s de la entrega ni los derechos legales del consumidor."],
    ["3. Da\xF1os no cubiertos", "No cubre da\xF1os causados por manipulaci\xF3n del cliente o de terceros, golpes, instalaci\xF3n incorrecta, uso indebido, modificaciones o uso contrario a las especificaciones. La exclusi\xF3n debe corresponder a la causa del da\xF1o; instalar o manipular normalmente el repuesto no anula por s\xED solo la garant\xEDa."],
    ["4. Compatibilidad e instalaci\xF3n", "Verific\xE1 la referencia, modelo y especificaciones antes de instalar. Se recomienda instalaci\xF3n por personal competente y seguir las indicaciones del fabricante. Si not\xE1s una anomal\xEDa, suspend\xE9 el uso y contactanos antes de intervenir la pieza."],
    ["5. Solicitud de garant\xEDa", "Contact\xE1 a PitStop al +506 8865-8421 o pitstoprepuestoscr@gmail.com. Indic\xE1 el n\xFAmero de comprobante, repuesto y descripci\xF3n de la falla; aport\xE1 fotos o videos cuando sea posible. Coordinaremos la recepci\xF3n y evaluaci\xF3n del producto y la soluci\xF3n que corresponda conforme a la normativa aplicable."],
    ["6. Pago, entrega y comprobante", "El monto recibido y el saldo pendiente son los indicados en este comprobante. El saldo se cancela al entregar, salvo acuerdo distinto documentado. El env\xEDo indicado es gratuito. Las fechas de llegada son estimadas; cualquier cambio se comunicar\xE1 al cliente. Este comprobante acredita el pago y no sustituye el documento fiscal que corresponda."],
    ["7. Derechos del cliente", "Estas condiciones no limitan los derechos irrenunciables del consumidor, la garant\xEDa legal ni las soluciones que correspondan por incumplimiento. No constituyen una renuncia a reclamar por falta de conformidad o defectos del producto."]
  ];
}
async function receiptTermsPages(q, logo) {
  const pages = [];
  let canvas, c, y;
  function page() {
    canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1697;
    c = canvas.getContext("2d");
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 1200, 1697);
    c.fillStyle = "#101114";
    c.fillRect(0, 0, 1200, 190);
    c.drawImage(logo, 45, 0, 180, 180);
    c.fillStyle = "#fff";
    c.font = "bold 32px Arial";
    c.fillText("T\xC9RMINOS Y CONDICIONES", 270, 85);
    c.font = "23px Arial";
    c.fillText("Comprobante " + q.number, 270, 130);
    c.fillStyle = "#dd1222";
    c.fillRect(0, 190, 1200, 8);
    y = 255;
  }
  async function finish() {
    c.fillStyle = "#667080";
    c.font = "20px Arial";
    c.fillText("PITSTOP REPUESTOS \xB7 Condiciones de venta y garant\xEDa", 70, 1640);
    const b = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
    pages.push(new Uint8Array(await b.arrayBuffer()));
  }
  function wrap(s) {
    c.font = "22px Arial";
    const lines = [];
    for (const paragraph of s.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const next = line ? line + " " + word : word;
        if (c.measureText(next).width <= 1060) {
          line = next;
          continue;
        }
        if (line) lines.push(line);
        line = "";
        for (const ch of word) {
          if (c.measureText(line + ch).width > 1060) {
            lines.push(line);
            line = "";
          }
          line += ch;
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  }
  page();
  for (const [heading, body] of receiptTerms(q)) {
    const lines = wrap(body);
    if (y + 100 > 1550) {
      await finish();
      page();
    }
    c.fillStyle = "#d9142c";
    c.font = "bold 26px Arial";
    c.fillText(heading, 70, y);
    y += 34;
    for (const line of lines) {
      if (y > 1540) {
        await finish();
        page();
      }
      c.fillStyle = "#292d35";
      c.font = "22px Arial";
      c.fillText(line, 70, y);
      y += 29;
    }
    y += 17;
  }
  await finish();
  pages.push(await signaturePage(q, logo));
  return pages;
}
async function signaturePage(q, logo) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1697;
  const c = canvas.getContext("2d");
  c.fillStyle = "#fff";
  c.fillRect(0, 0, 1200, 1697);
  c.fillStyle = "#101114";
  c.fillRect(0, 0, 1200, 190);
  c.drawImage(logo, 45, 0, 180, 180);
  function text(s, y, size = 25, color = "#292d35") {
    c.fillStyle = color;
    c.font = `${size}px Arial`;
    c.fillText(s, 70, y);
  }
  c.fillStyle = "#fff";
  c.font = "bold 30px Arial";
  c.fillText("ACEPTACI\xD3N Y PAGO FINAL", 270, 85);
  c.font = "23px Arial";
  c.fillText("Comprobante " + q.number, 270, 130);
  c.fillStyle = "#dd1222";
  c.fillRect(0, 190, 1200, 8);
  const money2 = (n) => new Intl.NumberFormat("es-CR", { style: "currency", currency: q.currency || "CRC" }).format(Number(n || 0) / 100);
  text("Completar al entregar el pedido y recibir el pago final.", 260, 27);
  text("Cliente: " + (q.customerName || "________________________________"), 320);
  text("Tel\xE9fono: " + (q.customerPhone || "_______________________________"), 365);
  text("Identificaci\xF3n: ___________________________________________", 420);
  text("Fecha de entrega: _________________________________________", 475);
  text("ACEPTACI\xD3N DE CONDICIONES", 565, 28, "#d9142c");
  [
    "Declaro que recib\xED y le\xED los t\xE9rminos y condiciones adjuntos, incluyendo",
    "el plazo de garant\xEDa de cada repuesto, su cobertura y exclusiones.",
    "Acepto estas condiciones sin renunciar a mis derechos legales.",
    "La garant\xEDa comienza en la fecha de entrega efectiva registrada arriba."
  ].forEach((s, i) => text(s, 615 + i * 36));
  text("CONSTANCIA DE CANCELACI\xD3N DEL SALDO", 820, 28, "#d9142c");
  text("Total del pedido: " + money2(q.totalMinor), 875);
  text("Pagos registrados en este comprobante: " + money2(q.paidMinor ?? q.advanceMinor), 920);
  text("Saldo por cancelar antes de la entrega: " + money2(q.balanceMinor), 965);
  text("Monto recibido en la entrega: ______________________________", 1030);
  text("Fecha / medio de pago / referencia: ________________________", 1080);
  text("Saldo restante despu\xE9s de este pago: _______________________", 1130);
  text("PitStop confirma la cancelaci\xF3n total \xFAnicamente si el saldo restante", 1195, 23);
  text("es cero y su representante firma esta constancia de pago.", 1230, 23);
  c.strokeStyle = "#667080";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(70, 1390);
  c.lineTo(540, 1390);
  c.moveTo(660, 1390);
  c.lineTo(1130, 1390);
  c.stroke();
  text("Firma del cliente", 1430);
  c.fillText("Firma de quien recibe \xB7 PitStop", 660, 1430);
  text("Nombre: ______________________", 1485, 22);
  c.fillText("Nombre: ______________________", 660, 1485);
  text("Esta hoja sin completar ni firmar no acredita el pago del saldo.", 1570, 22, "#667080");
  text("PITSTOP REPUESTOS \xB7 Gracias por tu confianza.", 1640, 20, "#667080");
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
  return new Uint8Array(await blob.arrayBuffer());
}

// outputs/pitstop/dist/multiple-pdf.js?v=20261030
async function multiplePaymentPdf(q) {
  const logo = new Image();
  logo.src = new URL("./assets/logo.jpeg", import.meta.url).href;
  await logo.decode();
  const pages = [], W = 1200, H = 1697, crc = (n) => q.currency === "USD" ? "US$ " + new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n / 100) : "\u20A1" + new Intl.NumberFormat("es-CR").format(n / 100);
  let canvas, c, y;
  const text = (s, x, yy, size = 24, bold = false, right = false) => {
    c.font = `${bold ? 700 : 400} ${size}px Arial`;
    c.fillStyle = "#202126";
    c.textAlign = right ? "right" : "left";
    c.fillText(s, x, yy);
  };
  function page() {
    canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    c = canvas.getContext("2d");
    c.fillStyle = "#fff";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#101114";
    c.fillRect(0, 0, W, 200);
    c.drawImage(logo, 45, 5, 190, 190);
    c.font = "bold 35px Arial";
    c.fillStyle = "#fff";
    c.textAlign = "right";
    c.fillText("COMPROBANTE DE PAGO", 1130, 85);
    c.font = "24px Arial";
    c.fillText(q.number, 1130, 130);
    c.fillStyle = "#dd1222";
    c.fillRect(0, 200, W, 8);
    text(q.customerName || "Cliente", 70, 260, 27, true);
    text("Tel\xE9fono: " + q.customerPhone, 70, 300);
    text("Fecha: " + new Intl.DateTimeFormat("es-CR").format(new Date(q.issuedAt)), 1130, 300, 23, false, true);
    y = 355;
  }
  async function finish() {
    text("Seguimiento: " + q.trackingCode, 70, H - 105, 24, true);
    text("PITSTOP REPUESTOS \xB7 Gracias por tu confianza", 70, H - 55, 21);
    text("P\xE1gina " + (pages.length + 1), 1130, H - 55, 21, false, true);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.94));
    pages.push(new Uint8Array(await blob.arrayBuffer()));
  }
  function wrap(s, width) {
    c.font = "24px Arial";
    let line = "", lines = [];
    for (const word of String(s).split(/\s+/)) {
      for (const ch of (line ? " " : "") + word) {
        if (c.measureText(line + ch).width > width) {
          lines.push(line);
          line = "";
        }
        line += ch;
      }
    }
    if (line) lines.push(line);
    return lines;
  }
  function headings() {
    c.fillStyle = "#f8e8eb";
    c.fillRect(70, y - 28, 1060, 48);
    text("REPUESTO", 85, y, 21, true);
    text("TOTAL", 760, y, 21, true, true);
    text(q.customPayment ? "ABONADO" : `ADELANTO ${q.advancePercent ?? 20}%`, 950, y, 21, true, true);
    text("SALDO", 1120, y, 21, true, true);
    y += 55;
  }
  page();
  headings();
  for (const item of q.items) {
    const lines = wrap(item.product, 465), height = Math.max(80, lines.length * 30 + 28);
    if (y + height > 1330) {
      await finish();
      page();
      headings();
    }
    lines.forEach((s, i) => text(s, 85, y + i * 30));
    text(crc(item.totalMinor), 760, y, 23, true, true);
    text(crc(item.paidMinor), 950, y, 23, true, true);
    text(crc(item.balanceMinor), 1120, y, 23, true, true);
    y += height;
    c.fillStyle = "#e2e4e8";
    c.fillRect(70, y - 38, 1060, 1);
  }
  if (y + 390 > 1450) {
    await finish();
    page();
  }
  for (const [label, value] of [["Env\xEDo GRATIS (0%)", 0], ["Total de la compra", q.totalMinor], [q.customPayment ? "Monto abonado" : `Adelanto recibido \xB7 ${q.advancePercent ?? 20}%`, q.paidMinor], ["Saldo pendiente", q.balanceMinor]]) {
    text(label, 85, y, 28, true);
    text(crc(value), 1120, y, 30, true, true);
    y += 65;
  }
  text("El saldo se cancela al momento de la entrega personal.", 85, y + 15, 24);
  text("Llegada estimada: " + q.arrival, 85, y + 58, 24);
  await finish();
  pages.push(...await receiptTermsPages(q, logo));
  return pdf(pages, W, H);
}
function pdf(pages, width, height) {
  const enc = new TextEncoder(), parts = [], offsets = [0];
  let size = 0;
  const add = (x2) => {
    const b = typeof x2 === "string" ? enc.encode(x2) : x2;
    parts.push(b);
    size += b.length;
  }, obj = (n, s) => {
    offsets[n] = size;
    add(`${n} 0 obj
${s}
endobj
`);
  };
  add("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  pages.forEach((entry, i) => {
    const bytes = entry.bytes || entry, w = entry.width || width, h = entry.height || height;
    const p = 3 + i * 3;
    obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${p + 1} 0 R >> >> /Contents ${p + 2} 0 R >>`);
    offsets[p + 1] = size;
    add(`${p + 1} 0 obj
<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>
stream
`);
    add(bytes);
    add("\nendstream\nendobj\n");
    const scale = Math.min(595.28 / w, 841.89 / h), pw = w * scale, ph = h * scale;
    const content = `q ${pw} 0 0 ${ph} ${(595.28 - pw) / 2} ${841.89 - ph} cm /Im0 Do Q
`;
    obj(p + 2, `<< /Length ${content.length} >>
stream
${content}endstream`);
  });
  const x = size;
  add(`xref
0 ${offsets.length}
0000000000 65535 f 
`);
  for (let i = 1; i < offsets.length; i++) add(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
  add(`trailer
<< /Size ${offsets.length} /Root 1 0 R >>
startxref
${x}
%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}

// outputs/pitstop/dist/payment-pdf.js?v=20261015
async function paymentPdf(q) {
  const crc = (value) => q.currency === "USD" ? "US$ " + new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value / 100) : "\u20A1" + new Intl.NumberFormat("es-CR", { maximumFractionDigits: 2 }).format(value / 100);
  if (q.items?.length) return multiplePaymentPdf(q);
  const logo = new Image();
  logo.src = new URL("./assets/logo.jpeg", import.meta.url).href;
  await logo.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  const c = canvas.getContext("2d");
  const font = (size, bold = false) => {
    c.font = `${bold ? "700" : "400"} ${size}px Arial, sans-serif`;
  };
  function wrap(value, width, size = 28) {
    font(size);
    const lines = [];
    let line = "";
    for (const word of String(value).replace(/\s+/g, " ").trim().split(" ")) {
      const next = line ? line + " " + word : word;
      if (c.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (c.measureText(line + char).width > width) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    if (line) lines.push(line);
    return lines;
  }
  const product = wrap(q.product, 700), name = wrap(q.customerName || "Cliente", 1060, 30), productHeight = Math.max(110, product.length * 38 + 46), nameHeight = name.length * 38;
  canvas.height = Math.max(1697, 1350 + productHeight + nameHeight);
  const box = (x, y2, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(x, y2, w, h);
  };
  const text = (value, x, y2, size = 28, color = "#202126", bold = false, right = false) => {
    font(size, bold);
    c.fillStyle = color;
    c.textAlign = right ? "right" : "left";
    c.fillText(value, x, y2);
  };
  box(0, 0, 1200, canvas.height, "#fff");
  box(0, 0, 1200, 290, "#090a0c");
  box(0, 290, 1200, 12, "#e20a18");
  c.drawImage(logo, 46, 8, 280, 280);
  text("COMPROBANTE DE PAGO", 1130, 100, 43, "#fff", true, true);
  text(q.number, 1130, 158, 28, "#fff", true, true);
  const date = new Intl.DateTimeFormat("es-CR", { timeZone: "America/Costa_Rica", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(q.issuedAt));
  text("Fecha: " + date, 1130, 210, 25, "#c4c6cc", false, true);
  text("RECIBIDO DE", 70, 365, 22, "#dd1222", true);
  name.forEach((line, i) => text(line, 70, 411 + i * 38, 30, "#202126", true));
  let y = 420 + nameHeight;
  const phone = String(q.customerPhone).replace(/^\+?/, "+");
  text("Tel\xE9fono: " + phone, 70, y, 26, "#5f626b");
  y += 60;
  box(70, y, 1060, 62, "#dd1222");
  text("DESCRIPCI\xD3N", 92, y + 41, 23, "#fff", true);
  text("IMPORTE", 1108, y + 41, 23, "#fff", true, true);
  y += 62;
  product.forEach((line, i) => text(line, 92, y + 45 + i * 38));
  text(crc(q.totalMinor), 1108, y + 45, 30, "#202126", true, true);
  y += productHeight;
  box(70, y, 1060, 2, "#e8e9ec");
  text("Costo del env\xEDo \xB7 GRATIS (0%)", 92, y + 50, 27);
  text(crc(q.shippingMinor), 1108, y + 50, 30, "#202126", true, true);
  y += 92;
  box(70, y, 1060, 2, "#e8e9ec");
  text("Total de la compra", 92, y + 50, 28);
  text(crc(q.totalMinor), 1108, y + 50, 32, "#202126", true, true);
  y += 92;
  box(70, y, 1060, 125, "#101114");
  text(q.customPayment ? "MONTO ABONADO" : `MONTO PAGADO \xB7 ADELANTO ${q.advancePercent ?? 20}%`, 94, y + 43, 24, "#fff", true);
  text(crc(q.paidMinor), 1106, y + 94, 48, "#fff", true, true);
  y += 150;
  box(70, y, 1060, 90, "#fff0f1");
  text("SALDO PENDIENTE", 94, y + 56, 27, "#dd1222", true);
  text(crc(q.balanceMinor), 1106, y + 56, 38, "#dd1222", true, true);
  y += 146;
  text("El saldo pendiente se cancela al momento de la entrega personal.", 70, y, 26);
  y += 80;
  text("\xA1Gracias por tu compra y por confiar en PitStop!", 70, y, 30, "#202126", true);
  text("Tu adelanto nos permite encargar el repuesto para vos.", 70, y + 44, 26, "#5f626b");
  if (q.trackingCode) text("Seguimiento: " + q.trackingCode, 70, canvas.height - 140, 23, "#202126", true);
  box(70, canvas.height - 100, 1060, 2, "#e8e9ec");
  text("PITSTOP REPUESTOS", 70, canvas.height - 48, 23, "#202126", true);
  text("CALIDAD QUE TE MUEVE", 1130, canvas.height - 48, 21, "#dd1222", true, true);
  const jpeg = await new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("No se pudo crear el PDF.")), "image/jpeg", 0.95));
  return pdf([{ bytes: new Uint8Array(await jpeg.arrayBuffer()), width: canvas.width, height: canvas.height }, ...await receiptTermsPages(q, logo)], 1200, 1697);
}

// outputs/pitstop/dist/receipt-file.js
async function receiptFile(file) {
  if (!file) return null;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024 || file.size === 0) throw new Error("Selecciona una imagen JPG, PNG o WEBP de hasta 4 MB.");
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(file);
  });
  return { contentType: file.type, base64: data.slice(data.indexOf(",") + 1) };
}

// outputs/pitstop/dist/multiple-sale-ui.js?v=20261015
function initMultipleSale({ call, context = () => ({}), check = () => true, owner = false, onSaved = () => {
} }) {
  const dialog = document.createElement("dialog");
  dialog.className = "multi-dialog";
  dialog.setAttribute("aria-label", owner ? "Editar venta m\xFAltiple" : "Generar venta m\xFAltiple");
  dialog.innerHTML = `<div class="multi-heading"><h2>${owner ? "Editar" : "Generar"} venta m\xFAltiple</h2><button type="button" data-close aria-label="Cerrar">\xD7</button></div><p>Selecciona las cotizaciones del mismo cliente. El adelanto y el saldo se suman por producto.</p><form data-search><label>Tel\xE9fono del cliente<input data-phone type="tel" required placeholder="+506 8888 8888"></label><button class="button" type="submit">Buscar cotizaciones</button></form><label>Filtrar por nombre del repuesto<input data-filter type="search" placeholder="Nombre del repuesto"></label><div data-list class="multi-list"></div><button type="button" data-more hidden>Ver m\xE1s cotizaciones</button><div data-totals class="multi-totals" aria-live="polite"></div><form data-save><fieldset data-fields><label class="payment-currency-choice"><input data-usd type="checkbox"> Pagado en d\xF3lares <small>El comprobante completo se emitir\xE1 en USD.</small></label><label class="paid-field">Monto abonado (opcional)<input data-paid inputmode="decimal" maxlength="15" placeholder="En blanco: adelanto del 20%"><small data-paid-hint>Es el total pagado, no solo la diferencia.</small></label>${owner ? "" : '<label>Nombre del cliente (opcional)<input data-name maxlength="120"></label><label>Direcci\xF3n de entrega<textarea data-address required maxlength="1000" rows="2"></textarea></label><label>Comprobante de pago (opcional)<input data-receipt type="file" accept="image/jpeg,image/png,image/webp"></label>'}<p>${owner ? "Los importes, el PDF y el seguimiento se actualizar\xE1n. Se conserva el c\xF3digo." : "Estas cotizaciones se convertir\xE1n en una sola venta aprobada."}</p><button type="submit" class="button" data-submit>${owner ? "Guardar cambios" : "Crear venta m\xFAltiple y PDF"}</button></fieldset></form><p data-status role="status"></p><div data-success hidden><label>C\xF3digo de seguimiento<input data-code readonly></label><button type="button" data-copy>Copiar c\xF3digo</button><button type="button" data-pdf>Descargar PDF nuevamente</button></div>`;
  document.body.append(dialog);
  const $2 = (s) => dialog.querySelector(s), money2 = (n) => $2("[data-usd]").checked ? "US$ " + new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n / 100) : "\u20A1" + new Intl.NumberFormat("es-CR").format(n / 100);
  let selected = /* @__PURE__ */ new Map(), rows = /* @__PURE__ */ new Map(), cursor = null, phone = "", sale = null, busy = false, requestId2, documentData;
  function render() {
    const list = $2("[data-list]");
    list.replaceChildren();
    const term = $2("[data-filter]").value.toLocaleLowerCase("es");
    for (const row of rows.values()) {
      if (term && !row.product.toLocaleLowerCase("es").includes(term)) continue;
      const label = document.createElement("label"), input = document.createElement("input"), span = document.createElement("span");
      label.className = "multi-option";
      input.type = "checkbox";
      input.checked = selected.has(row.id);
      input.disabled = busy;
      span.textContent = `${row.product} \xB7 ${new Intl.DateTimeFormat("es-CR").format(new Date(row.createdAt))} \xB7 ${money2($2("[data-usd]").checked ? row.totalCents : row.totalMinor)} \xB7 ${row.arrival}`;
      input.addEventListener("change", () => {
        if (input.checked) selected.set(row.id, row);
        else selected.delete(row.id);
        requestId2 = null;
        render();
      });
      label.append(input, span);
      list.append(label);
    }
    const values = [...selected.values()], total = values.reduce((n, r) => n + ($2("[data-usd]").checked ? r.totalCents : r.totalMinor), 0), defaultPaid = values.reduce((n, r) => n + ($2("[data-usd]").checked ? r.paidUsdMinor : r.paidMinor), 0);
    const raw = $2("[data-paid]").value.trim().replace(",", "."), paid = raw ? Math.round(Number(raw) * 100) : defaultPaid, valid = (!raw || /^\d{1,12}(?:\.\d{1,2})?$/.test(raw)) && Number.isSafeInteger(paid) && paid >= 0 && paid <= total;
    $2("[data-paid]").setCustomValidity(valid ? "" : "El abono debe estar entre cero y el total.");
    $2("[data-paid-hint]").textContent = "Monto total pagado en " + ($2("[data-usd]").checked ? "USD" : "CRC") + ". En blanco: 20% habitual. Sin separadores de miles.";
    $2("[data-totals]").textContent = !valid ? "Revisa el monto abonado." : `${values.length} seleccionadas \xB7 Total: ${money2(total)} \xB7 Abonado: ${money2(paid)} \xB7 Saldo: ${money2(total - paid)}`;
    $2("[data-submit]").disabled = busy || !valid || values.length < 2 || values.length > 20;
    $2("[data-more]").hidden = !cursor;
  }
  async function search(more = false) {
    if (busy || !check()) return;
    busy = true;
    $2("[data-phone]").disabled = true;
    render();
    try {
      const newPhone = $2("[data-phone]").value.trim();
      if (!more) {
        phone = newPhone;
        selected.clear();
        rows.clear();
        cursor = null;
        requestId2 = null;
      }
      const { data } = await call("multiQuoteOptions", { ...context(), phone, cursor: more ? cursor : null, ...sale ? { saleId: sale.id } : {} });
      for (const row of [...data.rows, ...data.selected || []]) rows.set(row.id, row);
      if (!more) for (const row of data.selected || []) selected.set(row.id, row);
      cursor = data.next;
      $2("[data-status]").textContent = rows.size ? "Selecciona al menos dos cotizaciones." : "No hay cotizaciones disponibles.";
    } catch (e) {
      $2("[data-status]").textContent = e.message || "No se pudo buscar.";
    } finally {
      busy = false;
      $2("[data-phone]").disabled = false;
      render();
    }
  }
  $2("[data-search]").addEventListener("submit", (e) => {
    e.preventDefault();
    search();
  });
  $2("[data-more]").onclick = () => search(true);
  $2("[data-filter]").oninput = render;
  $2("[data-paid]").oninput = () => {
    requestId2 = null;
    render();
  };
  $2("[data-usd]").onchange = () => {
    requestId2 = null;
    $2("[data-paid]").value = "";
    render();
  };
  $2("[data-phone]").oninput = () => {
    selected.clear();
    rows.clear();
    cursor = null;
    requestId2 = null;
    render();
  };
  async function download() {
    const blob = await paymentPdf(documentData), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url;
    a.download = "PitStop-" + documentData.number + ".pdf";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 6e4);
  }
  $2("[data-save]").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy || !check()) return;
    busy = true;
    $2("[data-phone]").disabled = true;
    render();
    $2("[data-fields]").disabled = true;
    $2("[data-status]").textContent = "Guardando venta\u2026";
    try {
      requestId2 ?? (requestId2 = crypto.randomUUID());
      const payload = { ...context(), paidAmount: $2("[data-paid]").value.trim(), paymentCurrency: $2("[data-usd]").checked ? "USD" : "CRC", requestId: requestId2, items: [...selected.values()].map((r) => ({ id: r.id, quoteVersion: r.quoteVersion })), ...sale ? { saleId: sale.id, version: sale.version } : { customer: { phone, name: $2("[data-name]").value.trim(), address: $2("[data-address]").value.trim() }, receipt: await receiptFile($2("[data-receipt]").files[0]) } };
      const { data } = await call("saveMultipleSale", payload);
      documentData = { ...data.paymentDocument, trackingCode: data.trackingCode };
      $2("[data-code]").value = data.trackingCode;
      $2("[data-success]").hidden = false;
      $2("[data-save]").hidden = true;
      $2("[data-search]").hidden = true;
      $2("[data-list]").replaceChildren();
      $2("[data-more]").hidden = true;
      $2("[data-status]").textContent = sale ? "Venta actualizada." : "Venta m\xFAltiple creada.";
      onSaved();
      try {
        await download();
      } catch {
        $2("[data-status]").textContent += " No se pudo descargar; usa Descargar PDF nuevamente.";
      }
    } catch (e2) {
      $2("[data-status]").textContent = e2.message || "No se pudo guardar. Vuelve a buscar las cotizaciones.";
    } finally {
      busy = false;
      $2("[data-phone]").disabled = false;
      $2("[data-fields]").disabled = false;
      if (!documentData) render();
    }
  });
  $2("[data-pdf]").onclick = () => download().catch(() => {
    $2("[data-status]").textContent = "No se pudo generar el PDF. Intenta nuevamente.";
  });
  $2("[data-copy]").onclick = async () => {
    try {
      await navigator.clipboard.writeText($2("[data-code]").value);
      $2("[data-status]").textContent = "C\xF3digo copiado.";
    } catch {
      $2("[data-code]").select();
      $2("[data-status]").textContent = "Copia el c\xF3digo seleccionado.";
    }
  };
  $2("[data-close]").onclick = () => {
    if (!busy) dialog.close();
  };
  dialog.addEventListener("cancel", (e) => {
    if (busy) e.preventDefault();
  });
  const open = async (item) => {
    if (!check()) return;
    sale = item || null;
    selected.clear();
    rows.clear();
    cursor = null;
    phone = "";
    requestId2 = null;
    documentData = null;
    $2("[data-filter]").value = "";
    $2("[data-phone]").value = sale?.customer?.phone || "";
    $2("[data-phone]").readOnly = !!sale;
    $2("[data-save]").reset();
    $2("[data-usd]").checked = sale?.paymentDocument?.currency === "USD";
    $2("[data-paid]").value = sale?.paymentDocument?.customPayment ? (sale.paymentDocument.paidMinor / 100).toFixed(2) : "";
    $2("[data-save]").hidden = false;
    $2("[data-search]").hidden = false;
    $2("[data-success]").hidden = true;
    $2("[data-status]").textContent = "";
    render();
    dialog.showModal();
    if (sale) await search();
  };
  open.close = () => {
    dialog.close();
    selected.clear();
    rows.clear();
    documentData = null;
    $2("[data-list]").replaceChildren();
    $2("[data-code]").value = "";
  };
  return open;
}

// outputs/pitstop/dist/clipboard.js
async function copyMessage(message) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(message);
      return;
    }
  } catch {
  }
  const field = document.createElement("textarea");
  field.value = message;
  field.readOnly = true;
  field.style.cssText = "position:fixed;left:-9999px;top:0";
  document.body.append(field);
  const previous = document.activeElement;
  try {
    field.select();
    field.setSelectionRange(0, field.value.length);
    if (!document.execCommand("copy")) throw new Error("Copia manual requerida");
  } finally {
    field.remove();
    previous?.focus({ preventScroll: true });
  }
}

// outputs/pitstop/dist/sales-search.js?v=20261015
function initSalesSearch({ call, checkSeller: checkSeller2, context }) {
  const $2 = (id) => document.getElementById(id);
  let rows = [], cursor = null, phone = "", generation = 0, busy = false;
  async function search(reset) {
    if (busy || !checkSeller2()) return;
    busy = true;
    const stamp = ++generation;
    if (reset) {
      phone = $2("sales-search-phone").value.trim();
      rows = [];
      cursor = null;
    }
    $2("sales-search-button").disabled = true;
    $2("sales-search-more").disabled = true;
    $2("sales-search-state").textContent = "Buscando ventas\u2026";
    try {
      const { data } = await call("searchSales", { ...context(), phone, cursor: reset ? null : cursor });
      if (stamp !== generation) return;
      rows = reset ? data.rows : [...rows, ...data.rows];
      cursor = data.next;
      render();
      $2("sales-search-state").textContent = rows.length ? `${rows.length} ventas encontradas.` : "No hay ventas para este tel\xE9fono.";
    } catch {
      $2("sales-search-state").textContent = "No se pudo buscar. Revisa el tel\xE9fono y vuelve a intentarlo.";
    } finally {
      busy = false;
      $2("sales-search-button").disabled = false;
      $2("sales-search-more").disabled = false;
    }
  }
  function render() {
    const list = $2("sales-search-results");
    list.replaceChildren();
    for (const sale of rows) {
      const card = document.createElement("article");
      card.className = "quote-card";
      const title = document.createElement("h3"), info = document.createElement("p"), state = document.createElement("p"), pdf2 = document.createElement("button"), copy = document.createElement("button"), code = document.createElement("input");
      title.textContent = sale.product;
      info.textContent = `+${sale.customerPhone} \xB7 ${new Intl.DateTimeFormat("es-CR", { timeZone: "America/Costa_Rica", dateStyle: "short" }).format(new Date(sale.createdAt))} \xB7 ${sale.status === "cancelled" ? "Cancelada" : sale.status === "pending" ? "Por aprobar" : "Aprobada"}`;
      pdf2.textContent = "Descargar comprobante PDF";
      copy.textContent = "Copiar c\xF3digo de seguimiento";
      for (const b of [pdf2, copy]) {
        b.type = "button";
        b.className = "button";
      }
      code.readOnly = true;
      code.hidden = true;
      code.setAttribute("aria-label", "C\xF3digo de seguimiento");
      state.setAttribute("role", "status");
      let data;
      async function action(mode) {
        if (!checkSeller2()) return;
        pdf2.disabled = copy.disabled = true;
        state.textContent = "Preparando\u2026";
        try {
          data = (await call("saleDocuments", { ...context(), phone: sale.customerPhone, saleId: sale.saleId })).data;
          code.value = data.trackingCode;
          code.hidden = false;
          if (mode === "copy") {
            try {
              await copyMessage(data.trackingCode);
              state.textContent = "C\xF3digo copiado. El cliente puede usarlo en pitstop-cbe24.web.app.";
            } catch {
              code.focus();
              code.select();
              state.textContent = "Copia el c\xF3digo seleccionado.";
            }
          } else {
            const blob = await paymentPdf({ ...data.paymentDocument, trackingCode: data.trackingCode }), url = URL.createObjectURL(blob), a = document.createElement("a");
            a.href = url;
            a.download = "PitStop-" + data.paymentDocument.number + ".pdf";
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 6e4);
            state.textContent = "PDF listo. Revisa las descargas del navegador.";
          }
        } catch {
          state.textContent = "No se pudo recuperar esta venta. Busca nuevamente e int\xE9ntalo otra vez.";
        } finally {
          pdf2.disabled = copy.disabled = false;
        }
      }
      pdf2.addEventListener("click", () => action("pdf"));
      copy.addEventListener("click", () => action("copy"));
      card.append(title, info, pdf2, copy, code, state);
      list.append(card);
    }
    $2("sales-search-more").hidden = !cursor;
  }
  $2("sales-search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    search(true);
  });
  $2("sales-search-more").addEventListener("click", () => search(false));
}

// outputs/pitstop/dist/payment-pdf.js?v=20261029
async function paymentPdf2(q) {
  const crc = (value) => q.currency === "USD" ? "US$ " + new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value / 100) : "\u20A1" + new Intl.NumberFormat("es-CR", { maximumFractionDigits: 2 }).format(value / 100);
  if (q.items?.length) return multiplePaymentPdf(q);
  const logo = new Image();
  logo.src = new URL("./assets/logo.jpeg", import.meta.url).href;
  await logo.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  const c = canvas.getContext("2d");
  const font = (size, bold = false) => {
    c.font = `${bold ? "700" : "400"} ${size}px Arial, sans-serif`;
  };
  function wrap(value, width, size = 28) {
    font(size);
    const lines = [];
    let line = "";
    for (const word of String(value).replace(/\s+/g, " ").trim().split(" ")) {
      const next = line ? line + " " + word : word;
      if (c.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (c.measureText(line + char).width > width) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    if (line) lines.push(line);
    return lines;
  }
  const product = wrap(q.product, 700), name = wrap(q.customerName || "Cliente", 1060, 30), productHeight = Math.max(110, product.length * 38 + 46), nameHeight = name.length * 38;
  canvas.height = Math.max(1697, 1350 + productHeight + nameHeight);
  const box = (x, y2, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(x, y2, w, h);
  };
  const text = (value, x, y2, size = 28, color = "#202126", bold = false, right = false) => {
    font(size, bold);
    c.fillStyle = color;
    c.textAlign = right ? "right" : "left";
    c.fillText(value, x, y2);
  };
  box(0, 0, 1200, canvas.height, "#fff");
  box(0, 0, 1200, 290, "#090a0c");
  box(0, 290, 1200, 12, "#e20a18");
  c.drawImage(logo, 46, 8, 280, 280);
  text("COMPROBANTE DE PAGO", 1130, 100, 43, "#fff", true, true);
  text(q.number, 1130, 158, 28, "#fff", true, true);
  const date = new Intl.DateTimeFormat("es-CR", { timeZone: "America/Costa_Rica", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(q.issuedAt));
  text("Fecha: " + date, 1130, 210, 25, "#c4c6cc", false, true);
  text("RECIBIDO DE", 70, 365, 22, "#dd1222", true);
  name.forEach((line, i) => text(line, 70, 411 + i * 38, 30, "#202126", true));
  let y = 420 + nameHeight;
  const phone = String(q.customerPhone).replace(/^\+?/, "+");
  text("Tel\xE9fono: " + phone, 70, y, 26, "#5f626b");
  y += 60;
  box(70, y, 1060, 62, "#dd1222");
  text("DESCRIPCI\xD3N", 92, y + 41, 23, "#fff", true);
  text("IMPORTE", 1108, y + 41, 23, "#fff", true, true);
  y += 62;
  product.forEach((line, i) => text(line, 92, y + 45 + i * 38));
  text(crc(q.totalMinor), 1108, y + 45, 30, "#202126", true, true);
  y += productHeight;
  box(70, y, 1060, 2, "#e8e9ec");
  text("Costo del env\xEDo \xB7 GRATIS (0%)", 92, y + 50, 27);
  text(crc(q.shippingMinor), 1108, y + 50, 30, "#202126", true, true);
  y += 92;
  box(70, y, 1060, 2, "#e8e9ec");
  text("Total de la compra", 92, y + 50, 28);
  text(crc(q.totalMinor), 1108, y + 50, 32, "#202126", true, true);
  y += 92;
  box(70, y, 1060, 125, "#101114");
  text(q.customPayment ? "MONTO ABONADO" : `MONTO PAGADO \xB7 ADELANTO ${q.advancePercent ?? 20}%`, 94, y + 43, 24, "#fff", true);
  text(crc(q.paidMinor), 1106, y + 94, 48, "#fff", true, true);
  y += 150;
  box(70, y, 1060, 90, "#fff0f1");
  text("SALDO PENDIENTE", 94, y + 56, 27, "#dd1222", true);
  text(crc(q.balanceMinor), 1106, y + 56, 38, "#dd1222", true, true);
  y += 146;
  text("El saldo pendiente se cancela al momento de la entrega personal.", 70, y, 26);
  y += 80;
  text("\xA1Gracias por tu compra y por confiar en PitStop!", 70, y, 30, "#202126", true);
  text("Tu adelanto nos permite encargar el repuesto para vos.", 70, y + 44, 26, "#5f626b");
  if (q.trackingCode) text("Seguimiento: " + q.trackingCode, 70, canvas.height - 140, 23, "#202126", true);
  box(70, canvas.height - 100, 1060, 2, "#e8e9ec");
  text("PITSTOP REPUESTOS", 70, canvas.height - 48, 23, "#202126", true);
  text("CALIDAD QUE TE MUEVE", 1130, canvas.height - 48, 21, "#dd1222", true, true);
  const jpeg = await new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("No se pudo crear el PDF.")), "image/jpeg", 0.95));
  return pdf([{ bytes: new Uint8Array(await jpeg.arrayBuffer()), width: canvas.width, height: canvas.height }, ...await receiptTermsPages(q, logo)], 1200, 1697);
}

// outputs/pitstop/dist/quotation-image.js?v=20261002c
async function quotationImage(q) {
  const crc = (value) => q.currency === "USD" ? "US$ " + new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value / 100) : "\u20A1" + new Intl.NumberFormat("es-CR", { maximumFractionDigits: 2 }).format(value / 100);
  const logo = new Image();
  logo.src = new URL("./assets/logo.jpeg", import.meta.url).href;
  await logo.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  const ctx = canvas.getContext("2d");
  const font = (size = 28, bold = false) => {
    ctx.font = `${bold ? "700" : "400"} ${size}px Arial, sans-serif`;
  };
  function wrap(text2, width, size = 28) {
    font(size);
    const lines = [];
    let line = "";
    for (const word of String(text2).replace(/\s+/g, " ").trim().split(" ")) {
      const candidate = line ? line + " " + word : word;
      if (ctx.measureText(candidate).width <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (ctx.measureText(line + char).width > width) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    if (line) lines.push(line);
    return lines;
  }
  const product = wrap(q.product, 700), rowHeight = Math.max(105, product.length * 38 + 48);
  canvas.height = 1700 + rowHeight;
  const rect = (x, y2, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y2, w, h);
  };
  const text = (value, x, y2, size = 28, color = "#202126", bold = false, align = "left") => {
    font(size, bold);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y2);
  };
  rect(0, 0, 1200, canvas.height, "#ffffff");
  rect(0, 0, 1200, 290, "#090a0c");
  rect(0, 290, 1200, 12, "#e20a18");
  ctx.drawImage(logo, 46, 8, 280, 280);
  text("COTIZACI\xD3N", 1130, 105, 58, "#ffffff", true, "right");
  text(q.number, 1130, 162, 28, "#ffffff", true, "right");
  const date = new Intl.DateTimeFormat("es-CR", { timeZone: "America/Costa_Rica", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(q.issuedAt));
  text("Fecha: " + date, 1130, 210, 25, "#c4c6cc", false, "right");
  text("COTIZADO PARA", 70, 365, 21, "#dd1222", true);
  text("Cliente \xB7 +" + q.customerPhone, 70, 410, 30, "#202126", true);
  text("Repuestos por encargo \xB7 Pedido especial", 70, 458, 25, "#5f626b");
  rect(70, 510, 1060, 62, "#dd1222");
  text("DESCRIPCI\xD3N", 92, 551, 23, "#fff", true);
  text("IMPORTE", 1108, 551, 23, "#fff", true, "right");
  let y = 572;
  product.forEach((line, i) => text(line, 92, y + 45 + i * 38, 28));
  text(crc(q.productMinor), 1108, y + 45, 30, "#202126", true, "right");
  y += rowHeight;
  rect(70, y, 1060, 2, "#e8e9ec");
  text("Env\xEDo", 92, y + 50);
  text("GRATIS", 240, y + 50, 24, "#dd1222", true);
  text(crc(q.shippingMinor), 1108, y + 50, 28, "#202126", false, "right");
  y += 90;
  rect(70, y, 1060, 2, "#e8e9ec");
  text("Subtotal", 730, y + 54, 27);
  text(crc(q.subtotalMinor), 1108, y + 54, 30, "#202126", true, "right");
  y += 86;
  rect(70, y, 1060, 104, "#101114");
  text("TOTAL", 94, y + 65, 30, "#fff", true);
  text(crc(q.totalMinor), 1106, y + 69, 48, "#fff", true, "right");
  y += 164;
  text("CONDICIONES DE PAGO", 70, y, 23, "#dd1222", true);
  y += 28;
  const rows = [["Total", q.totalMinor], [`Adelanto \xB7 ${q.advancePercent ?? 20}%`, q.advanceMinor], ["Saldo pendiente", q.balanceMinor]];
  for (const [label, amount] of rows) {
    rect(70, y, 1060, 66, label.startsWith("Adelanto") ? "#fff0f1" : "#f4f5f7");
    text(label, 94, y + 43, 27, "#202126", true);
    text(crc(amount), 1106, y + 43, 30, "#202126", true, "right");
    y += 70;
  }
  y += 40;
  text("Con el adelanto procedemos a encargar tu repuesto.", 70, y, 26);
  text("El saldo se cancela al momento de la entrega personal.", 70, y + 40, 26);
  y += 108;
  text("LLEGADA ESTIMADA", 70, y, 20, "#dd1222", true);
  wrap(q.arrival, 510, 28).forEach((line, i) => text(line, 70, y + 40 + i * 34, 28, "#202126", true));
  text("GARANT\xCDA", 680, y, 20, "#dd1222", true);
  wrap(q.warranty, 450, 28).forEach((line, i) => text(line, 680, y + 40 + i * 34, 28, "#202126", true));
  rect(70, canvas.height - 100, 1060, 2, "#e8e9ec");
  text("Gracias por la confianza.", 70, canvas.height - 48, 26, "#5f626b");
  text("CALIDAD QUE TE MUEVE", 1130, canvas.height - 48, 21, "#dd1222", true, "right");
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("No se pudo crear la imagen.")), "image/png"));
}

// outputs/pitstop/dist/whatsapp.js?v=20260927-copy-message2
function costaRicaPhone(value) {
  if (typeof value !== "string") throw new Error("Revisa el tel\xE9fono del cliente. Debe tener +506 y 8 d\xEDgitos.");
  let phone = value.trim().replace(/[\s().-]/g, "");
  if (/^\d{8}$/.test(phone)) phone = "506" + phone;
  if (!/^\+?506\d{8}$/.test(phone)) throw new Error("Revisa el tel\xE9fono del cliente. Debe tener +506 y 8 d\xEDgitos.");
  return phone.replace(/^\+/, "");
}

// outputs/pitstop/dist/config.js
var firebaseConfig = {
  apiKey: "AIzaSyATSzfKdW4KHc5IRsZh5rDJoOQyqroojQ4",
  authDomain: "pitstop-cbe24.firebaseapp.com",
  projectId: "pitstop-cbe24",
  appId: "1:90657894963:web:9f7ae390f8c679a7c46946"
};
var region = "us-central1";
var appCheckSiteKey = "6LeDqMotAAAAAJ_CNs1-e59S8--oW2IQP43-1n1O";

// outputs/pitstop/dist/app.js
var $ = (id) => document.getElementById(id);
var money = (minor, currency = "USD") => new Intl.NumberFormat("es-CR", { style: "currency", currency }).format(minor / 100);
var api;
var requestId;
var pendingPayload;
var lastResult;
var sellerDay;
var saleBusy = false;
var today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica", year: "numeric", month: "2-digit", day: "2-digit" }).format(/* @__PURE__ */ new Date());
var earnings = initSellerEarnings((name, data) => api(name)(data));
var presence = initPresence((name, data) => api(name)(data));
var sellers = [];
async function loadSellers() {
  const { data } = await api("ownerSellers")({ action: "list" });
  sellers = data.names;
  const select = $("seller");
  select.replaceChildren(new Option("Selecciona vendedor", ""));
  for (const name of sellers) select.add(new Option(name, name));
  try {
    const saved = JSON.parse(localStorage.getItem("pitstop-seller") || "null");
    const name = saved?.name?.toLowerCase() === "lija" ? "Esteban" : sellers.find((n) => n.toLowerCase() === saved?.name?.toLowerCase());
    if (name) {
      select.value = name;
      sellerDay = today();
    }
  } catch {
  }
  select.disabled = false;
}
function checkSeller() {
  if (!sellers.includes($("seller").value)) {
    notice("El vendedor es obligatorio. Selecciona tu nombre.", true);
    $("seller").focus();
    return false;
  }
  sellerDay = today();
  return true;
}
$("seller").addEventListener("change", () => {
  sellerDay = today();
  try {
    localStorage.setItem("pitstop-seller", JSON.stringify({ name: $("seller").value }));
  } catch {
  }
  if (lastResult) {
    clearResult();
    notice("Vendedor actualizado. Calcula nuevamente.");
  }
});
for (const id of ["product", "cost", "weight", "quote-phone", "product-url", "product-url-2"]) $(id).addEventListener("input", () => {
  if (lastResult) {
    clearResult();
    notice("Datos actualizados. Calcula nuevamente.");
  }
});
$("quote-phone").addEventListener("blur", () => {
  try {
    $("quote-phone").value = "+" + costaRicaPhone($("quote-phone").value);
  } catch {
  }
});
$("create-sale").addEventListener("click", () => {
  if (!checkSeller() || !lastResult) return;
  $("sale-form").reset();
  $("sale-paid-usd").checked = $("quote-paid-usd").checked;
  $("customer-phone").value = lastResult.customerPhone || $("quote-phone").value;
  $("sale-error").textContent = "";
  $("sale-summary").textContent = `${lastResult.product} \xB7 ${money(lastResult.totalCents)} \xB7 Vendedor: ${lastResult.seller}`;
  updateSalePayment();
  $("sale-dialog").showModal();
});
$("cancel-sale").addEventListener("click", () => {
  $("sale-dialog").close();
});
$("sale-dialog").addEventListener("cancel", (e) => {
  if (saleBusy) e.preventDefault();
});
$("sale-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (saleBusy || !lastResult || !checkSeller()) return;
  const snapshot = lastResult, customer = { phone: $("customer-phone").value.trim(), name: $("customer-name").value.trim(), address: $("customer-address").value.trim() };
  if (!/^\+?\d{8,15}$/.test(customer.phone.replace(/[\s().-]/g, ""))) {
    $("sale-error").textContent = "Ingresa un tel\xE9fono de 8 a 15 d\xEDgitos, con c\xF3digo de pa\xEDs si corresponde.";
    return;
  }
  saleBusy = true;
  $("sale-fields").disabled = true;
  $("save-sale").textContent = "Guardando\u2026";
  $("sale-error").textContent = "";
  try {
    const receipt = await receiptFile($("payment-receipt").files[0]);
    const { data: saleResult } = await api("createSale")({ paidAmount: $("sale-paid-amount").value.trim(), paymentCurrency: $("sale-paid-usd").checked ? "USD" : "CRC", terms: { arrival: $("image-arrival").value.trim(), warranty: $("image-warranty").value.trim() }, calculationId: snapshot.calculationId, quoteVersion: snapshot.quoteVersion ?? 0, seller: $("seller").value.trim(), sellerDay, customer, receipt });
    $("sale-dialog").close();
    removeSearchQuote(snapshot.calculationId);
    resetCalculation();
    $("sale-form").reset();
    notice("Venta creada. Puedes iniciar un nuevo c\xE1lculo.");
    $("sale-success").showModal();
    lastPaymentDocument = saleResult.paymentDocument ? { ...saleResult.paymentDocument, trackingCode: saleResult.trackingCode } : null;
    $("sale-tracking-code").value = saleResult.trackingCode || "";
    paymentPdfBlob = null;
    $("receipt-pdf-status").textContent = "";
    $("download-receipt-pdf").hidden = !lastPaymentDocument;
    if (lastPaymentDocument) await downloadPaymentPdf();
  } catch (error) {
    $("sale-error").textContent = !error.code || error.code === "functions/invalid-argument" ? error.message : error.code === "functions/already-exists" ? "Este c\xE1lculo ya tiene una venta registrada." : error.code === "functions/failed-precondition" ? "Recupera la cotizaci\xF3n nuevamente: su descuento o estado pudo cambiar." : "No se confirm\xF3 el guardado. Revisa los datos e intenta nuevamente; no se duplicar\xE1 la venta.";
  } finally {
    saleBusy = false;
    $("sale-fields").disabled = false;
    $("save-sale").textContent = "Guardar venta";
  }
});
try {
  $("exchange-rate").value = localStorage.getItem("pitstop-exchange-rate") || "";
} catch {
}
$("exchange-rate").addEventListener("input", () => {
  try {
    localStorage.setItem("pitstop-exchange-rate", $("exchange-rate").value);
  } catch {
  }
  if (lastResult) {
    clearResult();
    notice("Tipo de cambio actualizado. Pulsa Calcular repuesto para actualizar tu cotizaci\xF3n.");
  }
});
$("shipping-origin").addEventListener("change", () => {
  if (lastResult) {
    clearResult();
    notice("Origen actualizado. Pulsa Calcular repuesto para actualizar tu cotizaci\xF3n.");
  }
});
function notice(message, error = false) {
  $("notice").textContent = message;
  $("notice").classList.toggle("error", error);
}
function copyMode(active){
  for(const id of ['discount','create-sale','quotation-image'])$(id).disabled=active
  $('copy-hint').hidden=!active
}
function clearResult(){
  copyMode(false)

  closeImage();
  lastResult = void 0;
  $("sale-status").textContent = "";
  $("create-sale").disabled = false;
  $("result-data").hidden = true;
  $("result-empty").hidden = false;
}
function currencyChanged() {
  if (lastResult) renderResult(lastResult);
}
$("currency").addEventListener("change", currencyChanged);
function renderResult(item){
  copyMode(!!item.copyPreview)

  lastResult = item;
  $("discount").value = String(item.discountPercent ?? 0);
  $("result-empty").hidden = true;
  $("result-data").hidden = false;
  const crc = $("currency").value === "CRC", valid = !!item.exchangeRateCents, rate = item.exchangeRateCents;
  const discount = item.discountPercent ?? 0;
  $("discount-summary").hidden = !discount;
  $("discount-summary").textContent = discount ? `Antes: ${money(crc ? item.crcRoundingUnit === 1e3 ? Math.ceil(item.totalBeforeDiscountCents * rate / 1e7) * 1e5 : Math.round(item.totalBeforeDiscountCents * rate / 100) : item.totalBeforeDiscountCents, crc ? "CRC" : "USD")} \xB7 Descuento aplicado: ${discount}%` : "";
  $("total").textContent = crc ? valid ? money(item.totalCrcMinor, "CRC") : "\u2014" : money(item.totalCents);
  $("total-caption").textContent = crc ? valid ? item.crcRoundingUnit === 1e3 ? "Colones \xB7 Redondeado hacia arriba a \u20A11.000" : "Colones costarricenses \xB7 CRC" : "Conversi\xF3n no disponible. Selecciona d\xF3lares o intenta de nuevo en unos momentos." : "D\xF3lares estadounidenses \xB7 USD";
  $("conversion").hidden = !crc || !valid;
  if (crc && valid) {
    $("converted-total").textContent = `Total en d\xF3lares: ${money(item.totalCents)}`;
    $("used-rate").textContent = `US$ 1 = ${money(rate, "CRC")} \xB7 Tipo de cambio ingresado`;
  }
  $("result-origin").textContent = item.shippingOrigin === "COLOMBIA" ? "Colombia" : "USA";
  $("result-product").textContent = item.product;
  $("result-cost").textContent = money(item.costCents);
  $("result-weight").textContent = `${item.weightGrams / 1e3} kg`;
}
function resetCalculation() {
  $("quote-paid-usd").checked = false;
  $("quote-phone").value = "";
  $("product-url").value = "";
  $("product-url-2").value = "";
  $("second-product-link").hidden = true;
  $("add-product-link").hidden = false;
  $("add-product-link").setAttribute("aria-expanded", "false");
  $("product").value = "";
  $("cost").value = "";
  $("weight").value = "";
  requestId = void 0;
  pendingPayload = void 0;
  clearResult();
}
$("discount").addEventListener("change", async () => {
  if (!lastResult || quoteBusy || saleBusy) return;
  if (!checkSeller()) return;
  const snapshot = lastResult, discountPercent = Number($("discount").value);
  quoteBusy = true;
  for (const id of ["discount", "seller", "fields", "exchange-rate", "new", "create-sale", "quotation-image"]) $(id).disabled = true;
  renderSearch();
  notice("Aplicando descuento\u2026");
  try {
    const { data } = await api("setQuoteDiscount")({ calculationId: snapshot.calculationId, customerPhone: snapshot.customerPhone, quoteVersion: snapshot.quoteVersion ?? 0, discountPercent, seller: $("seller").value.trim(), sellerDay });
    renderResult(data);
    searchRows = searchRows.map((row) => row.calculationId === data.calculationId ? { ...row, ...data } : row);
    notice(discountPercent ? `Descuento del ${discountPercent}% aplicado.` : "Cotizaci\xF3n sin descuento.");
  } catch (error) {
    clearResult();
    notice(error.code === "functions/failed-precondition" ? "Esta cotizaci\xF3n ya tiene una venta." : error.code === "functions/aborted" ? "La cotizaci\xF3n cambi\xF3. B\xFAscala y recup\xE9rala nuevamente." : "No se confirm\xF3 el descuento. Busca y recupera la cotizaci\xF3n antes de continuar.", true);
  } finally {
    quoteBusy = false;
    for (const id of ["discount", "seller", "fields", "exchange-rate", "new", "create-sale", "quotation-image"]) $(id).disabled = false;
    renderSearch();
  }
});
$("new").addEventListener("click", () => {
  resetCalculation();
  notice("Ingresa los datos del siguiente repuesto.");
  $("product").focus();
});
$("sale-success-ok").addEventListener("click", () => {
  $("sale-success").close();
  $("product").focus();
});
$("calculator-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (quoteBusy || !checkSeller()) return;
  const clean = (id) => $(id).value.trim().replace(",", ".");
  const product = $("product").value.trim(), cost = clean("cost"), weight = clean("weight"), exchangeRate = clean("exchange-rate"), shippingOrigin = $("shipping-origin").value;
  if (!/^\+?\d{8,15}$/.test($("quote-phone").value.trim().replace(/[\s().-]/g, ""))) {
    notice("Ingresa el tel\xE9fono completo del cliente, de 8 a 15 d\xEDgitos.", true);
    $("quote-phone").focus();
    return;
  }
  try {
    const url = new URL($("product-url").value.trim());
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error();
  } catch {
    notice("Ingresa un enlace v\xE1lido del repuesto que comience con https:// o http://.", true);
    $("product-url").focus();
    return;
  }
  if (product.length < 3 || !/^\d{1,9}(\.\d{1,2})?$/.test(cost) || Number(cost) <= 0 || !/^\d{1,4}(\.\d{1,3})?$/.test(weight) || Number(weight) <= 0 || Number(weight) > 1e3) {
    notice("Revisa el nombre (m\xEDnimo 3 caracteres), el costo positivo (2 decimales) y el peso (hasta 1.000 kg, con 3 decimales).", true);
    return;
  }
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(exchangeRate) || Number(exchangeRate) < 1 || Number(exchangeRate) > 1e4) {
    notice("Ingresa un tipo de cambio entre \u20A11 y \u20A110.000 por d\xF3lar, con hasta 2 decimales.", true);
    $("exchange-rate").focus();
    return;
  }
  for (const id of ["product-url-2"]) {
    const value = $(id).value.trim();
    if (value) {
      try {
        const url = new URL(value);
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error();
      } catch {
        notice("Revisa el segundo enlace o deja la casilla vac\xEDa.", true);
        $(id).focus();
        return;
      }
    }
  }
  const payload = JSON.stringify({ productUrl2: $("product-url-2").value.trim(), customerPhone: $("quote-phone").value.trim(), productUrl: $("product-url").value.trim(), product, cost, weight, currency: "USD", exchangeRate, shippingOrigin, seller: $("seller").value.trim(), sellerDay });
  if (payload !== pendingPayload) {
    requestId = crypto.randomUUID();
    pendingPayload = payload;
  }
  $("seller").disabled = true;
  $("fields").disabled = true;
  $("exchange-rate").disabled = true;
  $("new").disabled = true;
  quoteBusy = true;
  renderSearch();
  $("calculate").textContent = "Calculando\u2026";
  clearResult();
  try {
    const { data } = await api("calculate")({ ...JSON.parse(payload), requestId, presence: presence.context() });
    await presence.calculated();
    renderResult(data);
    notice("Tu cotizaci\xF3n est\xE1 lista.");
    requestId = void 0;
    pendingPayload = void 0;
  } catch (error) {
    const messages = { "functions/resource-exhausted": "Espera unos segundos antes de realizar otro c\xE1lculo.", "functions/invalid-argument": "Revisa el costo en d\xF3lares y el peso. El costo debe ser de al menos US$ 0,01 y no superar US$ 999.999,99.", "functions/unauthenticated": "No se pudo validar la sesi\xF3n. Recarga la p\xE1gina." };
    notice(messages[error.code] || "No se pudo completar el c\xE1lculo. Revisa tu conexi\xF3n e intenta de nuevo.", true);
  } finally {
    quoteBusy = false;
    renderSearch();
    $("seller").disabled = false;
    $("fields").disabled = false;
    $("exchange-rate").disabled = false;
    $("new").disabled = false;
    $("calculate").innerHTML = 'Calcular repuesto <span aria-hidden="true">\u2197</span>';
  }
});
async function start() {
  if (!firebaseConfig.apiKey || !firebaseConfig.appId || !appCheckSiteKey) {
    notice("La calculadora est\xE1 pendiente de activaci\xF3n.");
    return;
  }
  try {
    const base = "https://www.gstatic.com/firebasejs/12.19.0/";
    const [app, authentication, functions, check] = await Promise.all([import(base + "firebase-app.js"), import(base + "firebase-auth.js"), import(base + "firebase-functions.js"), import(base + "firebase-app-check.js")]);
    const firebase = app.initializeApp(firebaseConfig);
    check.initializeAppCheck(firebase, { provider: new check.ReCaptchaEnterpriseProvider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
    const auth = authentication.getAuth(firebase);
    await auth.authStateReady();
    if (!auth.currentUser) await authentication.signInAnonymously(auth);
    const backend = functions.getFunctions(firebase, region);
    const raw = (name) => functions.httpsCallable(backend, name);
    const secured = await unlockCalculator(raw, auth, authentication);
    api = (name) => async (data) => {
      const result = await secured(name, data);
      if (["createSale", "saveMultipleSale"].includes(name)) document.dispatchEvent(new Event("pitstop:sale-saved"));
      return result;
    };
    await loadSellers();
    earnings.start();
    await presence.prepare();
    $("fields").disabled = false;
    $("calculate").disabled = false;
    $("search-button").disabled = false;
    $("sales-search-button").disabled = false;
    notice("");
  } catch {
    document.querySelector("#calculator-login [role=alert]").textContent = "No se pudo conectar. Recarga la p\xE1gina para intentar nuevamente.";
    notice("No se pudo conectar la calculadora. Revisa tu conexi\xF3n o int\xE9ntalo m\xE1s tarde.", true);
  }
}
var searchRows = [];
var searchCursor = null;
var searchPhone = "";
var searchBusy = false;
var quoteBusy = false;
function removeSearchQuote(id) {
  searchRows = searchRows.filter((row) => row.calculationId !== id);
  renderSearch();
}
function renderSearch() {
  const target = $("quote-results");
  target.replaceChildren();
  for (const item of searchRows) {
    const card = document.createElement("article"), title = document.createElement("h3"), info = document.createElement("p"), button = document.createElement("button");
    card.className = "quote-card";
    title.textContent = item.product;
    info.textContent = `+${item.customerPhone} \xB7 ${new Intl.DateTimeFormat("es-CR", { timeZone: "America/Costa_Rica", dateStyle: "short", timeStyle: "short" }).format(new Date(item.createdAt))}`;
    button.type = "button";
    button.textContent = "Recuperar cotizaci\xF3n";
    button.className = "button";
    button.disabled = quoteBusy || saleBusy;
    button.addEventListener("click", () => {
      if (!checkSeller() || quoteBusy || saleBusy) return;
      $("quote-paid-usd").checked = item.customerTerms?.currency === "USD";
      if (item.customerTerms) {
        $("image-arrival").value = item.customerTerms.arrival;
        $("image-warranty").value = item.customerTerms.warranty;
      }
      $("product").value = item.product;
      $("quote-phone").value = "+" + item.customerPhone;
      $("product-url").value = item.productUrl;
      $("product-url-2").value = item.productUrl2 || "";
      $("second-product-link").hidden = !item.productUrl2;
      $("add-product-link").hidden = !!item.productUrl2;
      $("add-product-link").setAttribute("aria-expanded", String(!!item.productUrl2));
      $("cost").value = (item.costCents / 100).toFixed(2);
      $("weight").value = String(item.weightGrams / 1e3);
      $("shipping-origin").value = item.shippingOrigin;
      $("exchange-rate").value = (item.exchangeRateCents / 100).toFixed(2);
      try {
        localStorage.setItem("pitstop-exchange-rate", $("exchange-rate").value);
      } catch {
      }
      requestId = void 0;
      pendingPayload = void 0;
      renderResult({ ...item, seller: $("seller").value.trim() });
      notice("Cotizaci\xF3n recuperada con su precio y tipo de cambio originales. Ya puedes crear la venta.");
      $("calculator-title").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    card.append(title, info, button);
    target.append(card);
  }
  $("search-more").hidden = !searchCursor;
}
async function searchQuotes(reset = true) {
  if (searchBusy || !api || !checkSeller()) return;
  searchBusy = true;
  $("search-button").disabled = true;
  $("search-more").disabled = true;
  if (reset) {
    searchPhone = $("search-phone").value.trim();
    searchRows = [];
    searchCursor = null;
    renderSearch();
  }
  $("search-state").textContent = "Buscando cotizaciones\u2026";
  try {
    const { data } = await api("searchQuotes")({ phone: searchPhone, seller: $("seller").value.trim(), sellerDay, cursor: reset ? null : searchCursor });
    searchRows = reset ? data.rows : [...searchRows, ...data.rows];
    searchCursor = data.next;
    renderSearch();
    $("search-state").textContent = searchRows.length ? `${searchRows.length} cotizaciones disponibles.` : "No hay cotizaciones sin venta para este tel\xE9fono.";
  } catch (error) {
    $("search-state").textContent = error.code === "functions/invalid-argument" ? "Ingresa el tel\xE9fono completo, de 8 a 15 d\xEDgitos." : error.code === "functions/resource-exhausted" ? "Espera unos segundos antes de buscar otra vez." : "No se pudo completar la b\xFAsqueda. Intenta nuevamente.";
  } finally {
    searchBusy = false;
    $("search-button").disabled = false;
    $("search-more").disabled = false;
  }
}
$("quote-search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  searchQuotes();
});
$("search-more").addEventListener("click", () => searchQuotes(false));
currencyChanged();
start();
var imageBlob = null;
var imageUrl = null;
function closeImage() {
  if ($("image-dialog").open) $("image-dialog").close();
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = null;
  imageBlob = null;
  $("image-preview").removeAttribute("src");
  $("download-image").removeAttribute("href");
}
$("close-image").addEventListener("click", closeImage);
$("quotation-image").addEventListener("click", async () => {
  if (!lastResult || quoteBusy || saleBusy || !checkSeller()) return;
  const terms = { arrival: $("image-arrival").value.trim(), warranty: $("image-warranty").value.trim() };
  if (!terms.arrival || !terms.warranty) {
    $("image-status").textContent = "Completa la llegada estimada y la garant\xEDa.";
    return;
  }
  const snapshot = lastResult;
  quoteBusy = true;
  const locked = ["quote-paid-usd", "image-arrival", "image-warranty", "quotation-image", "discount", "seller", "fields", "exchange-rate", "new", "create-sale"];
  for (const id of locked) $(id).disabled = true;
  renderSearch();
  $("image-status").textContent = "Preparando cotizaci\xF3n\u2026";
  try {
    const { data } = await api("issueCustomerQuotation")({ paymentCurrency: $("quote-paid-usd").checked ? "USD" : "CRC", terms, calculationId: snapshot.calculationId, customerPhone: snapshot.customerPhone, quoteVersion: snapshot.quoteVersion ?? 0, seller: $("seller").value.trim(), sellerDay });
    const blob = await quotationImage(data);
    if (lastResult !== snapshot) return;
    closeImage();
    imageBlob = blob;
    imageUrl = URL.createObjectURL(blob);
    $("image-preview").src = imageUrl;
    $("download-image").href = imageUrl;
    $("download-image").download = "PitStop-" + data.number + ".png";
    $("image-copy-status").textContent = "";
    $("image-dialog").showModal();
    $("image-status").textContent = "Cotizaci\xF3n lista: " + data.number;
  } catch (error) {
    $("image-status").textContent = error.code === "functions/failed-precondition" ? "La cotizaci\xF3n cambi\xF3. Recup\xE9rala nuevamente." : "No se pudo preparar la imagen. Revisa tu conexi\xF3n e intenta nuevamente.";
  } finally {
    quoteBusy = false;
    for (const id of locked) $(id).disabled = false;
    renderSearch();
  }
});
$("copy-image").addEventListener("click", async () => {
  if (!imageBlob) return;
  $("copy-image").disabled = true;
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") throw new Error();
    await navigator.clipboard.write([new ClipboardItem({ "image/png": imageBlob })]);
    $("image-copy-status").textContent = "Imagen copiada. Abre el chat de WhatsApp y pega con Ctrl+V o Pegar.";
  } catch {
    $("image-copy-status").textContent = "Este navegador no permiti\xF3 copiar la imagen. Puedes descargar el PNG y adjuntarlo en WhatsApp.";
  } finally {
    $("copy-image").disabled = false;
  }
});
var lastPaymentDocument = null;
var paymentPdfBlob = null;
var paymentPdfBusy = false;
async function downloadPaymentPdf() {
  if (!lastPaymentDocument || paymentPdfBusy) return;
  paymentPdfBusy = true;
  $("download-receipt-pdf").disabled = true;
  $("receipt-pdf-status").textContent = "Preparando comprobante PDF\u2026";
  try {
    paymentPdfBlob ?? (paymentPdfBlob = await paymentPdf2(lastPaymentDocument));
    const url = URL.createObjectURL(paymentPdfBlob), link = document.createElement("a");
    link.href = url;
    link.download = "PitStop-" + lastPaymentDocument.number + ".pdf";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 6e4);
    $("receipt-pdf-status").textContent = "Comprobante listo. Si no comenz\xF3 la descarga, pulsa Descargar comprobante PDF.";
  } catch {
    $("receipt-pdf-status").textContent = "La venta se guard\xF3. No se pudo generar el PDF; pulsa Descargar comprobante PDF para reintentar.";
  } finally {
    paymentPdfBusy = false;
    $("download-receipt-pdf").disabled = false;
  }
}
$("download-receipt-pdf").addEventListener("click", downloadPaymentPdf);
initSalesSearch({ call: (name, payload) => api(name)(payload), checkSeller, context: () => ({ seller: $("seller").value.trim(), sellerDay }) });
$("copy-sale-code").addEventListener("click", async () => {
  try {
    await copyMessage($("sale-tracking-code").value);
    $("sale-code-status").textContent = "C\xF3digo copiado para el cliente.";
  } catch {
    $("sale-tracking-code").focus();
    $("sale-tracking-code").select();
    $("sale-code-status").textContent = "Selecciona y copia el c\xF3digo.";
  }
});
$("add-product-link").addEventListener("click", () => {
  $("second-product-link").hidden = false;
  $("add-product-link").hidden = true;
  $("add-product-link").setAttribute("aria-expanded", "true");
  $("product-url-2").focus();
});
$("remove-product-link").addEventListener("click", () => {
  const hadValue = !!$("product-url-2").value;
  $("product-url-2").value = "";
  $("second-product-link").hidden = true;
  $("add-product-link").hidden = false;
  $("add-product-link").setAttribute("aria-expanded", "false");
  if (hadValue && lastResult) {
    clearResult();
    notice("Enlace actualizado. Calcula nuevamente.");
  }
  $("add-product-link").focus();
});
var openMultiple = initMultipleSale({ call: (name, data) => api(name)(data), context: () => ({ seller: $("seller").value.trim(), sellerDay }), check: () => {
  if (!api) {
    notice("Espera a que conecte la calculadora.", true);
    return false;
  }
  return checkSeller();
}, onSaved: () => {
  searchRows = [];
  renderSearch();
  resetCalculation();
} });
$("open-multiple-sale").addEventListener("click", () => openMultiple());
$("quote-paid-usd").addEventListener("change", () => {
  closeImage();
});
function updateSalePayment() {
  if (!lastResult) return;
  const usd = $("sale-paid-usd").checked, currency = usd ? "USD" : "CRC", total = usd ? lastResult.totalCents : lastResult.totalCrcMinor;
  const raw = $("sale-paid-amount").value.trim().replace(",", "."), paid = raw ? Math.round(Number(raw) * 100) : depositMinor(total, usd ? "USD" : "CRC");
  const valid = (!raw || /^\d{1,12}(?:\.\d{1,2})?$/.test(raw)) && Number.isSafeInteger(paid) && paid >= 0 && paid <= total;
  $("sale-paid-amount").setCustomValidity(valid ? "" : "El abono debe estar entre cero y el total, con hasta dos decimales.");
  $("sale-paid-hint").textContent = "Total pagado por el cliente en " + currency + ". Sin separadores de miles. En blanco se usa el 20% habitual.";
  $("sale-payment-preview").textContent = valid ? `Total: ${money(total, currency)} \xB7 Abonado: ${money(paid, currency)} \xB7 Pendiente: ${money(total - paid, currency)}` : "Revisa el monto abonado.";
}
$("sale-paid-amount").addEventListener("input", updateSalePayment);
$("sale-paid-usd").addEventListener("change", () => {
  $("sale-paid-amount").value = "";
  updateSalePayment();
});
var themeButton = $("theme-toggle");
function showTheme() {
  const dark = document.documentElement.dataset.theme === "dark";
  themeButton.textContent = dark ? "\u2600 Modo claro" : "\u263E Modo oscuro";
  themeButton.setAttribute("aria-pressed", String(dark));
}
themeButton.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("pitstop-theme", next);
  } catch {
  }
  showTheme();
});
showTheme();

;
// Each tab owns its draft, calculation and retry identity. Never resubmit on switch.
{
 const workspace=document.querySelector('.workspace')
 const strip=document.createElement('div')
 strip.className='calc-tabs'
 strip.setAttribute('role','group')
 strip.setAttribute('aria-label','Calculadoras abiertas')
 workspace.prepend(strip)
 const list=document.createElement('div')
 const plus=document.createElement('button')
 plus.type='button'
 plus.textContent='+'
 plus.setAttribute('aria-label','Agregar calculadora')
 strip.append(list,plus)
 const keys=['quote-phone','product-url','product-url-2','product','cost','weight','shipping-origin','currency','exchange-rate','image-arrival','image-warranty']
 function snapshot(){
   return {values:keys.map(id=>$(id).value),paid:$('quote-paid-usd').checked,second:!$('second-product-link').hidden,
     item:lastResult,requestId,pendingPayload,message:$('notice').textContent,error:$('notice').classList.contains('error')}
 }
 const tabs=[{id:1}]
 let current=tabs[0]
 function activate(next){
   if(next===current)return
   current.state=snapshot()
   current=next
   resetCalculation()
   $('image-status').textContent=''
   const saved=next.state
   if(saved){
     keys.forEach((id,i)=>$(id).value=saved.values[i])
     $('quote-paid-usd').checked=saved.paid
     $('second-product-link').hidden=!saved.second
     $('add-product-link').hidden=saved.second
     $('add-product-link').setAttribute('aria-expanded',String(saved.second))
     requestId=saved.requestId
     pendingPayload=saved.pendingPayload
   }else{
     $('shipping-origin').value='USA'
     for(const id of ['image-arrival','image-warranty'])$(id).value=$(id).defaultValue
   }
   $('shipping-origin').dispatchEvent(new Event('change',{bubbles:true}))
   if(saved?.item)renderResult(saved.item)
   notice(saved?.message||'',!!saved?.error)
   draw()
 }
 function busy(){return quoteBusy||saleBusy||$('fields').disabled||($('quotation-image').disabled&&!lastResult?.copyPreview)}
 $('result-data').insertAdjacentHTML('afterbegin','<p id="copy-hint" hidden>Vista previa de la copia. Pulsa «Calcular repuesto» para crear una cotización independiente antes de aplicar descuentos, generar la imagen o vender.</p>')
 const menu=document.createElement('button')
 menu.type='button'
 menu.id='duplicate-tab'
 menu.hidden=true
 document.body.append(menu)
 let source
 function dismiss(){menu.hidden=true;source=null}
 function showMenu(tab,x,y){
   source=tab
   menu.disabled=tabs.length>=5||busy()
   menu.textContent=tabs.length>=5?'Duplicar · Máximo 5': 'Duplicar'
   menu.hidden=false
   menu.style.left=Math.max(6,Math.min(x,innerWidth-menu.offsetWidth-6))+'px'
   menu.style.top=Math.max(6,Math.min(y,innerHeight-menu.offsetHeight-6))+'px'
   menu.focus({preventScroll:true})
 }
 menu.onclick=()=>{if(source)addTab(source)}
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))dismiss()},true)
 document.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='Tab')dismiss()})
 window.addEventListener('wheel',dismiss,{passive:true})
 window.addEventListener('resize',dismiss)
 function draw(){
   dismiss()
   list.replaceChildren()
   for(const tab of tabs){
     const group=document.createElement('div'),pick=document.createElement('button')
     group.classList.toggle('selected',tab===current)
     pick.type='button'
     pick.textContent='Calculadora '+tab.id
     pick.setAttribute('aria-pressed',String(tab===current))
     let timer
     pick.oncontextmenu=e=>{
       e.preventDefault()
       clearTimeout(timer)
       const r=pick.getBoundingClientRect()
       showMenu(tab,e.clientX||r.left,e.clientY||r.bottom)
     }
     pick.onpointerdown=e=>{
       if(e.pointerType==='touch')timer=setTimeout(()=>showMenu(tab,e.clientX,e.clientY),550)
     }
     pick.onpointerup=pick.onpointercancel=pick.onpointerleave=()=>clearTimeout(timer)
     pick.onclick=()=>{if(menu.hidden&&!busy())activate(tab)}
     group.append(pick)
     if(tabs.length>1){
       const close=document.createElement('button')
       close.type='button'
       close.textContent='×'
       close.setAttribute('aria-label','Cerrar calculadora '+tab.id)
       close.onclick=()=>{
         if(busy())return
         const index=tabs.indexOf(tab)
         tabs.splice(index,1)
         if(tab===current)activate(tabs[index]||tabs[index-1])
         else draw()
       }
       group.append(close)
     }
     list.append(group)
   }
   plus.disabled=tabs.length>=5
   const active=list.querySelector('.selected')
   list.scrollLeft=Math.max(0,active.offsetLeft-(list.clientWidth-active.offsetWidth)/2)
 }
 plus.onclick=()=>addTab()
 function addTab(original){
   if(busy()||tabs.length>=5)return
   let id=1
   while(tabs.some(tab=>tab.id===id))id++
   const tab={id}
   if(original){
     const state=structuredClone(original===current?snapshot():original.state)
     delete state.requestId
     delete state.pendingPayload
     if(state.item){
       state.item.copyPreview=true
       delete state.item.calculationId
     }
     state.message=''
     state.error=false
     tab.state=state
     tabs.splice(tabs.indexOf(original)+1,0,tab)
   }else tabs.push(tab)
   activate(tab)
 }
 draw()
}
