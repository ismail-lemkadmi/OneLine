// Each connected route owns one subscription. Coalesce bursts and serialize snapshot reads.
let refreshLive;
function connectLive(load) {
  const badge = document.createElement("span");
  badge.className = "liveStatus";
  badge.setAttribute("role", "status");
  $(".login").before(badge);
  const status = (label, ok=false) => {
    if (badge.textContent !== label) badge.textContent = label;
    badge.classList.toggle("connected",ok);
  };

  let source, timer, watchdog, retry, controller;
  let stopped = false, running = false, pending = false;
  let loaded, latest, transport, generation = 0;
  let failures = 0, pollOnly = !window.EventSource;
  const valid = key => /^(closed|\d+-\d+-\d+-\d+)$/.test(key);

  async function sync(force=false) {
    if (stopped) return;
    if (running) {
      pending ||= force;
      return;
    }
    if (!force && loaded && loaded === latest) return;
    const key = latest;
    running = true;
    clearTimeout(retry);
    try {
      const success = await load();
      if (success === false) throw new Error("Snapshot unavailable");
      loaded = key;
      if (!stopped && transport) status(transport,true);
    } catch {
      if (!stopped) {
        status("Retrying");
        retry = setTimeout(() => sync(true),3000);
      }
    } finally {
      running = false;
      if (!stopped && (pending || key !== latest)) {
        const forceNext = pending;
        pending = false;
        sync(forceNext);
      }
    }
  }

  function checkpoint(key,label) {
    if (!valid(key) || stopped) return;
    latest = key;
    transport = label;
    if (loaded === latest) status(label,true);
    else sync();
  }

  function disconnect() {
    generation++;
    clearTimeout(timer);
    clearTimeout(watchdog);
    source?.close();
    controller?.abort();
    transport = null;
  }

  async function poll() {
    const id = generation;
    controller = new AbortController();
    const request = controller;
    const timeout = setTimeout(() => request.abort(),5000);
    try {
      const response = await fetch("events.php?poll=1",{cache:"no-store",signal:controller.signal});
      if (!response.ok) throw new Error();
      const {key} = await response.json();
      if (id !== generation) return;
      if (!valid(key)) throw new Error();
      checkpoint(key,"Auto");
      failures = 0;
    } catch {
      if (id !== generation) return;
      failures++;
      transport = null;
      status("Retrying");
      if (!loaded) sync();
    } finally {
      clearTimeout(timeout);
      if (id === generation) timer = setTimeout(poll,Math.min(15000,2000*2**failures));
    }
  }

  function start() {
    disconnect();
    if (stopped) return;
    if (!navigator.onLine) {
      clearTimeout(retry);
      status("Offline");
      return;
    }
    if (!loaded) status("Syncing");
    if (pollOnly) return poll();
    const id = generation;
    try {
      source = new EventSource("events.php");
    } catch {
      fallback();
      return;
    }
    function fallback() {
      if (id !== generation) return;
      disconnect();
      status("Retrying");
      poll();
      // Probe for streaming again after a temporary transport failure.
      watchdog = setTimeout(start,30000);
    }
    function received(event) {
      if (id !== generation || !valid(event.data)) return;
      clearTimeout(watchdog);
      watchdog = setTimeout(fallback,12000);
      checkpoint(event.data,"Live");
    }
    source.addEventListener("revision",received);
    source.addEventListener("heartbeat",received);
    source.addEventListener("renew",event=>{
      if (id !== generation) return;
      received(event);
      disconnect();
      timer = setTimeout(start,300);
    });
    source.addEventListener("polling",event=>{
      if (id !== generation) return;
      disconnect();
      pollOnly = true;
      checkpoint(event.data,"Auto");
      timer = setTimeout(poll,2000);
    });
    source.onerror = fallback;
    watchdog = setTimeout(fallback,3500);
  }

  const visible = () => { if (!document.hidden) start(); };
  refreshLive = () => sync(true);
  window.addEventListener("online",start);
  window.addEventListener("offline",start);
  document.addEventListener("visibilitychange",visible);
  start();
  return () => {
    stopped = true;
    disconnect();
    clearTimeout(retry);
    refreshLive = null;
    window.removeEventListener("online",start);
    window.removeEventListener("offline",start);
    document.removeEventListener("visibilitychange",visible);
  };
}
