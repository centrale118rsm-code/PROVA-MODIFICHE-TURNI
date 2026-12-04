    // ═══ ATTIVITÀ DI CHI USA L'APP ═══════════════════════════════════════
    // Per il pannello admin (cartella "Persone e accessi" › "Attività"): cosa guarda (le schermate,
    // già in viewHistory), cosa apre e cosa tocca (pulsanti, voci di menu, caselle del calendario,
    // "chi è in turno"), quando entra, esce e torna. Tutto finisce nella sessione, campo "acts"
    // (al massimo ACT_MAX voci), con una sola scrittura ogni 8 secondi al più.
    // Non si salva MAI quello che si scrive nei campi di testo né le password: solo cosa si tocca.
    // Stesso codice nelle app infermieri e autisti: cambia solo la raccolta delle sessioni.
    const ACT_MAX = 150;
    let sessionActs = [], actDirty = false, actTimer = null, actHiddenAt = 0;
    const actRef = () => typeof asSessRef === 'function' ? asSessRef() : db.collection('infermieri26_accessi');
    const ACT_ICON_WORDS = { close:'Chiudi', clear:'Chiudi', arrow_back:'Indietro', arrow_back_ios:'Indietro', menu:'Menu ☰', refresh:'Aggiorna', search:'Cerca', more_vert:'Altro', more_horiz:'Altro',
        chevron_left:'Indietro', chevron_right:'Avanti', navigate_before:'Indietro', navigate_next:'Avanti', notifications:'Notifiche', notifications_active:'Notifiche', settings:'Opzioni', tune:'Opzioni',
        share:'Condividi', print:'Stampa', picture_as_pdf:'PDF', delete:'Elimina', delete_outline:'Elimina', edit:'Modifica', add:'Aggiungi', send:'Invia', today:'Oggi', help:'Guida', help_outline:'Guida',
        info:'Informazioni', expand_more:'Apri', expand_less:'Chiudi', person:'La mia pagina', account_circle:'Account', chat:'Chat', forum:'Chat', check:'Conferma', done:'Conferma', undo:'Annulla',
        dark_mode:'Tema scuro', light_mode:'Tema chiaro', filter_list:'Filtro', calendar_month:'Calendario', event:'Calendario', zoom_in:'Ingrandisci', zoom_out:'Rimpicciolisci', fullscreen:'Schermo intero' };
    const actClean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    const actCut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
    function actView() { try { return currentViewLabel || ''; } catch(e) { return ''; } }
    function trackAct(k, w, d) {
        try {
            if(typeof SERVER_MODE !== 'undefined' && SERVER_MODE) return;
            w = actCut(actClean(w), 90); d = actCut(actClean(d), 120); if(!w) return;
            const now = Date.now(), last = sessionActs[sessionActs.length - 1];
            if(last && last.w === w && last.d === d && now - last.t < 1500) return;   // doppio tocco, o etichetta + casella
            sessionActs.push({ t: now, k, w, d, v: actCut(actClean(actView()), 60) });
            if(sessionActs.length > ACT_MAX) sessionActs.splice(0, sessionActs.length - ACT_MAX);
            actDirty = true; clearTimeout(actTimer); actTimer = setTimeout(actFlush, 8000);
        } catch(e) {}
    }
    function actFlush() {
        clearTimeout(actTimer); actTimer = null;
        if(!actDirty || typeof fbReady === 'undefined' || !fbReady || typeof sessionId === 'undefined') return;
        if(typeof fbAuth !== 'undefined' && fbAuth && !fbAuth.currentUser) { actTimer = setTimeout(actFlush, 8000); return; }   // aspetta l'accesso a Firebase
        actDirty = false;
        let who = null; try { who = userIdentity || null; } catch(e) {}
        actRef().doc(sessionId).set({ acts: sessionActs.slice(), actCount: sessionActs.length, app: (typeof DATA_NS !== 'undefined' && DATA_NS) ? 'prova' : 'ufficiale', identity: who, via: actVia(),
            lastActive: firebase.firestore.FieldValue.serverTimestamp() }, { merge:true }).catch(() => { actDirty = true; });
    }
    // Chi c'è dietro un "Ospite": l'account con cui si è entrati (autista nell'app infermieri e viceversa, familiare)
    function actVia() {
        try { const a = typeof ACCT_RO !== 'undefined' ? ACCT_RO : null; if(!a) return '';
            if(a.view === 'fam') return 'familiare' + (a.famOf ? ' di ' + a.famOf : '');
            return ((a.team === 'aut' ? 'autista ' : a.team === 'inf' ? 'infermiere ' : '') + (a.name || '')).trim(); } catch(e) { return ''; }
    }
    // Nome leggibile di quello che è stato toccato: aria-label, title, testo visibile (senza i nomi delle icone)
    function actLabel(el) {
        const a = el.getAttribute('aria-label') || el.getAttribute('title') || (el.dataset && el.dataset.act);
        if(a) return actClean(a);
        if(el.tagName === 'SELECT') { const o = el.options[el.selectedIndex]; return o ? actClean(o.text) : ''; }
        if(el.tagName === 'INPUT') {   // casella o scelta: il testo dell'etichetta e com'è rimasta
            const lb = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest('label');
            const t = lb ? actClean(lb.textContent) : (el.name || '');
            return t ? t + (el.type === 'checkbox' ? (el.checked ? ' → acceso' : ' → spento') : '') : '';
        }
        if((el.textContent || '').length > 400) return '';   // un contenitore grande, non un pulsante
        const c = el.cloneNode(true);
        c.querySelectorAll('.material-icons-round, .material-icons, .material-symbols-outlined, .material-symbols-rounded, svg, script, style, input, select, textarea').forEach(x => x.remove());
        let t = actClean(c.textContent);
        if(!t) { const ic = el.querySelector('.material-icons-round, .material-icons, .material-symbols-outlined, .material-symbols-rounded'); const n = ic ? actClean(ic.textContent) : ''; if(n) t = ACT_ICON_WORDS[n] || n.replace(/_/g, ' '); }
        if(!t && el.tagName === 'IMG') t = el.alt || '';
        return t;
    }
    // Dove è stato toccato: il titolo della finestra aperta, se c'è
    function actWhere(el) {
        const box = el.closest('[role="dialog"], .modal-content, .cc-scope, [id$="-modal"], [id$="-sheet"]'); if(!box) return '';
        const h = box.querySelector('h1, h2, h3, h4, .modal-title, .sheet-title'); return h ? actCut(actClean(h.textContent), 60) : '';
    }
    document.addEventListener('click', e => {
        try {
            const el = e.target && e.target.closest && e.target.closest('button, a, [onclick], [role="button"], [role="tab"], [role="menuitem"], summary, label, select, input[type="checkbox"], input[type="radio"]');
            if(!el) return;
            if(el.closest('#admin-panel-modal, #access-detail-modal')) return;   // il pannello admin non si registra
            if(el.tagName === 'LABEL' && el.querySelector('input[type="checkbox"], input[type="radio"]')) return;   // si registra la casella
            const oc = String(el.getAttribute('onclick') || '');
            if(/^\s*event\.stopPropagation\(\)\s*;?\s*$/.test(oc)) return;
            const w = actLabel(el); if(!w) return;
            const where = actWhere(el);
            trackAct('tap', w, where && where !== w ? 'in «' + where + '»' : '');
        } catch(err) {}
    }, true);
    document.addEventListener('change', e => {
        try { const el = e.target; if(!el || el.tagName !== 'SELECT' || el.closest('#admin-panel-modal')) return;
            const lb = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)); trackAct('tap', (lb ? actClean(lb.textContent) + ': ' : 'Scelto: ') + actLabel(el), ''); } catch(err) {}
    }, true);
    // entra, esce, torna
    document.addEventListener('visibilitychange', () => {
        if(document.visibilityState === 'hidden') { actHiddenAt = Date.now(); trackAct('app', 'Ha lasciato l’app', ''); actFlush(); }
        else if(actHiddenAt && Date.now() - actHiddenAt > 60000) { const m = Math.round((Date.now() - actHiddenAt) / 60000); trackAct('app', 'È tornato nell’app', 'dopo ' + (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min')); }
    });
    window.addEventListener('pagehide', () => { try { actFlush(); } catch(e) {} });
    // caselle del calendario e "chi è in turno": dicono anche il giorno e la persona
    function actRowDate(i) { try { const r = finalData[i]; return r ? parseInt(r[1].v) + ' ' + String(r[0].v || '').toLowerCase() : ''; } catch(e) { return ''; } }
    function actColName(c) { try { const h = finalData[0][c]; return actClean(h && h.v !== undefined ? h.v : h); } catch(e) { return ''; } }
    function actWrap(name, fn) {
        const o = window[name]; if(typeof o !== 'function' || o._act) return;
        const w = function() { try { fn.apply(this, arguments); } catch(e) {} return o.apply(this, arguments); };
        w._act = true; window[name] = w;
    }
    actWrap('handleCellClick', (r, c, month, day, wd, val) => { const n = actColName(c), v = actClean(val); trackAct('day', 'Ha aperto il turno' + (n ? ' di ' + n : '') + ' del ' + day + ' ' + String(month || '').toLowerCase(), v ? 'casella: ' + v : 'casella vuota'); });
    actWrap('dayStaffOpen', i => { const d = actRowDate(i); trackAct('day', 'Ha guardato chi è in turno' + (d ? ' il ' + d : ''), ''); });
    actWrap('openRepCal', () => trackAct('open', 'Ha aperto il calendario reperibilità', ''));
    setTimeout(() => trackAct('app', 'Ha aperto l’app', (() => { try { return getDeviceLabel(); } catch(e) { return ''; } })()), 1500);

    // ── Pannello admin: lettura ───────────────────────────────────────────
    // Passi di una sessione in ordine di tempo: schermate guardate (viewHistory) + tocchi (acts).
    function actSteps(s) {
        const out = [];
        (s.viewHistory || []).forEach(v => { if(v && v.view && v.view !== 'Avvio app') out.push({ t: +v.time || 0, k: 'view', w: v.view, d: '' }); });
        (s.acts || []).forEach(a => { if(a && a.w) out.push(a); });
        return out.sort((a, b) => a.t - b.t);
    }
    const ACT_KIND = { view: ['visibility', 'Ha guardato'], tap: ['touch_app', 'Ha toccato'], day: ['calendar_today', ''], open: ['open_in_new', ''], app: ['phone_iphone', ''] };
    function actStepHtml(a) {
        const K = ACT_KIND[a.k] || ACT_KIND.tap, hh = a.t ? new Date(a.t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';
        const txt = a.k === 'view' ? `Ha guardato <b>${admEsc(a.w)}</b>` : a.k === 'tap' ? `Ha toccato <b>«${admEsc(a.w)}»</b>` : `<b>${admEsc(a.w)}</b>`;
        const sub = [a.d, a.k === 'tap' && a.v && !/^in «/.test(a.d || '') ? 'in ' + a.v : ''].filter(Boolean).join(' · ');
        return `<li class="act-${a.k}"><span class="act-h">${hh}</span><span class="material-icons-round">${K[0]}</span><div>${txt}${sub ? `<small>${admEsc(sub)}</small>` : ''}</div></li>`;
    }
    const actOpen = new Set();
    function actToggle(id) { vibrate(); actOpen.has(id) ? actOpen.delete(id) : actOpen.add(id); admRenderTab(); }
    function actDur(s) { const st = admMs(s.startTime), la = admMs(s.lastActive) || st, m = Math.max(0, Math.round((la - st) / 60000)); return m < 1 ? 'meno di un minuto' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; }
    function actSessionCard(s, showName) {
        const steps = actSteps(s), open = actOpen.has(s.id), shown = open ? steps : steps.slice(-8);
        const st = admMs(s.startTime) || (steps[0] && steps[0].t), la = admMs(s.lastActive) || st;
        const on = s.online && la > Date.now() - 100000, nm = admSessName(s);
        const nViews = steps.filter(x => x.k === 'view').length, nTaps = steps.filter(x => x.k === 'tap' || x.k === 'day' || x.k === 'open').length;
        const day = st ? new Date(st).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
        const hm = ms => ms ? new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '—';
        return `<div class="act-sess${on ? ' on' : ''}">
            <div class="act-sess-h">${showName ? `<span class="adm-av${on ? ' on' : ''}">${admEsc(admInit(nm))}</span>` : ''}<div><b>${showName ? admEsc(nm) + ' · ' : ''}${admEsc(day)}, ${hm(st)}–${on ? 'adesso' : hm(la)}</b>
                <small>${admEsc(s.device || 'Dispositivo')} · ${actDur(s)} · ${nViews} ${nViews === 1 ? 'schermata' : 'schermate'}, ${nTaps} ${nTaps === 1 ? 'tocco' : 'tocchi'}${s.app === 'prova' ? ' · app di prova' : ''}${on ? ' · <span class="act-live">online</span>' : ''}</small></div></div>
            ${steps.length ? `<ul class="act-steps">${shown.map(actStepHtml).join('')}</ul>${steps.length > shown.length || open ? `<button class="adm-btn sm act-more" onclick="actToggle('${admEsc(s.id)}')"><span class="material-icons-round">${open ? 'expand_less' : 'expand_more'}</span>${open ? 'Mostra solo gli ultimi' : 'Mostra tutti i ' + steps.length + ' passi'}</button>` : ''}`
                : `<div class="adm-muted act-none">${s.acts ? 'Ha solo aperto l’app.' : 'Sessione di una versione dell’app che non registrava ancora i tocchi.'}</div>`}
        </div>`;
    }

    // ── Scheda "Attività" ─────────────────────────────────────────────────
    let actPeriod = 1, actWho = '', actQ = '';
    function admRenderAttivita() {
        const box = document.getElementById('adm-attivita'); if(!box) return;
        if(!admData) { box.innerHTML = admLoadingHtml(); return; }
        const from = actPeriod === 1 ? new Date().setHours(0, 0, 0, 0) : Date.now() - actPeriod * 864e5;
        const all = admReal().filter(s => (admMs(s.lastActive) || admMs(s.startTime)) >= from);
        const names = [...new Set(all.map(admSessName))].sort((a, b) => a.localeCompare(b));
        const q = actQ.trim().toLowerCase();
        const list = all.filter(s => !actWho || admSessName(s) === actWho)
            .filter(s => !q || [admSessName(s), s.device].concat(actSteps(s).map(x => x.w + ' ' + (x.d || ''))).some(x => String(x || '').toLowerCase().includes(q)))
            .sort((a, b) => (admMs(b.lastActive) || admMs(b.startTime)) - (admMs(a.lastActive) || admMs(a.startTime)));
        const steps = [].concat(...list.map(actSteps));
        const top = k => { const m = {}; steps.filter(x => k.includes(x.k) && !/^(Chiudi|Indietro|Annulla|OK|Ok)$/.test(x.w)).forEach(x => { m[x.w] = (m[x.w] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8); };
        const bars = arr => { const mx = Math.max(1, ...arr.map(x => x[1])); return arr.length ? `<div class="act-bars">${arr.map(([l, n]) => `<div class="act-bar"><span>${admEsc(l)}</span><i style="width:${Math.round(n / mx * 100)}%"></i><b>${n}</b></div>`).join('')}</div>` : '<div class="adm-empty sm"><span class="material-icons-round">hourglass_empty</span>Ancora niente</div>'; };
        const people = new Set(list.map(admSessName)).size, on = list.filter(s => s.online && admMs(s.lastActive) > Date.now() - 100000).length;
        const seg = [[1, 'Oggi'], [3, '3 giorni'], [7, '7 giorni'], [14, '14 giorni']].map(([v, l]) => `<button class="${actPeriod === v ? 'on' : ''}" onclick="actPeriod=${v};admRenderAttivita()">${l}</button>`).join('');
        box.innerHTML = `<div class="adm-note"><span class="material-icons-round">info</span><div>Per ogni volta che qualcuno apre l’app: <b>cosa guarda</b> (le schermate), <b>cosa apre e tocca</b> (pulsanti, menu, caselle del calendario) e <b>quando entra ed esce</b>, in ordine di tempo. Non si vede mai cosa scrive nei campi di testo.</div></div>
            <div class="adm-toolbar act-tools"><div class="adm-seg">${seg}</div>
                <select class="act-who" onchange="actWho=this.value;admRenderAttivita()"><option value="">Tutte le persone</option>${names.map(n => `<option${n === actWho ? ' selected' : ''}>${admEsc(n)}</option>`).join('')}</select>
                <div class="adm-search"><span class="material-icons-round">search</span><input type="search" placeholder="Cerca (es. reperibilità, Mi offro)" value="${admEsc(actQ)}" oninput="actQ=this.value;admRenderAttivita();const i=document.querySelector('#adm-attivita input[type=search]');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}"></div></div>
            <div class="adm-kpis">
                ${admKpi(on ? 'wifi_tethering' : 'groups', people, 'Persone', on ? on + ' online adesso' : 'nel periodo', on ? 'ok' : people ? 'info' : 'muted')}
                ${admKpi('login', list.length, 'Aperture', 'dell’app', 'info')}
                ${admKpi('visibility', steps.filter(x => x.k === 'view').length, 'Schermate', 'guardate', 'info')}
                ${admKpi('touch_app', steps.filter(x => x.k !== 'view' && x.k !== 'app').length, 'Tocchi', 'pulsanti e caselle', 'info')}
            </div>
            <div class="adm-grid2">
                <div class="adm-card"><h4><span class="material-icons-round">visibility</span>Cosa guardano di più</h4>${bars(top(['view']))}</div>
                <div class="adm-card"><h4><span class="material-icons-round">touch_app</span>Cosa toccano di più</h4>${bars(top(['tap', 'open']))}</div>
            </div>
            <div class="adm-sec-h"><span class="material-icons-round">timeline</span>Passo per passo, dalla più recente</div>
            ${list.length ? list.slice(0, 60).map(s => actSessionCard(s, true)).join('') + (list.length > 60 ? `<small class="adm-muted">Mostrate le 60 più recenti: scegli una persona per vedere le altre.</small>` : '')
                : '<div class="adm-empty"><span class="material-icons-round">hourglass_empty</span>Nessuna attività con questi filtri</div>'}`;
    }
