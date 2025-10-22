// ==UserScript==
// @name         Instagram Quick Picture Downloader v1.7.0 (IMAGES ONLY, action-bar buttons)
// @namespace    https://github.com/leandrolsouza
// @version      1.7.0
// @description  Download the visible IMAGE and the whole carousel (one per slide), ignoring videos. Works only in modal view.
// @author       Leandro Luiz de Souza
// @homepageURL  https://github.com/leandrolsouza
// @supportURL   https://www.linkedin.com/in/leandrolsouza/
// @updateURL    https://raw.githubusercontent.com/leandrolsouza/instagram-quick-picture-downloader/main/instagram-downloader.user.js
// @downloadURL  https://raw.githubusercontent.com/leandrolsouza/instagram-quick-picture-downloader/main/instagram-downloader.user.js
// @license      MIT
// @match        https://www.instagram.com/*
// @run-at       document-end
// @grant        GM_download
// @connect      *
// ==/UserScript==


(function () {
    'use strict';

    const BTN_WRAP = 'gm-inst-btn-wrap';
    const BTN_WRAP_BAR = 'gm-inst-btn-wrap-bar';
    const IG_STYLE_BTN = 'gm-ig-btn';
    const IG_STYLE_BTN2 = 'gm-ig-btn2';
    const TOAST = 'gm-inst-toast';
    
    const MAX_CAROUSEL_ITEMS = 50;
    const SLIDE_CHECK_INTERVAL = 120;
    const SLIDE_INITIAL_DELAY = 180;
    const SLIDE_CHANGE_TIMEOUT = 4500;
    const DOWNLOAD_DELAY = 150;
    const NAVIGATION_DELAY = 200;
    const OBSERVER_DEBOUNCE = 100;
    
    let IS_COLLECTING = false;
    let cancelCollection = false;

    const style = document.createElement('style');
    style.textContent = `
    .${BTN_WRAP}{
      position:absolute; top:8px; right:8px; z-index:2147483647;
      display:flex; gap:8px; align-items:center; pointer-events:auto; user-select:none; contain:paint;
    }
    .${BTN_WRAP} button{
      background:rgba(0,0,0,.78); color:#fff; border:none; padding:6px 10px; border-radius:6px; font-size:13px; cursor:pointer;
      line-height:1; pointer-events:auto; box-shadow:0 2px 8px rgba(0,0,0,.35)
    }
    .${BTN_WRAP} button:hover{ opacity:.95; transform:translateY(-1px); }
    .${TOAST}{
      position:fixed; left:50%; bottom:24px; transform:translateX(-50%);
      background:rgba(0,0,0,.85); color:#fff; padding:10px 14px; border-radius:8px;
      z-index:2147483647; font-size:13px; box-shadow:0 2px 10px rgba(0,0,0,.4);
      opacity:0; transition:opacity .18s ease; max-width:90vw; text-align:center; white-space:pre-line;
    }
    .${TOAST}.show{ opacity:1; }
    .${BTN_WRAP_BAR}{
      display:inline-flex; align-items:center; gap:0px;
    }
    .${IG_STYLE_BTN}, .${IG_STYLE_BTN2}{
      background:transparent; border:none; padding:8px; border-radius:0;
      display:flex; align-items:center; justify-content:center; cursor:pointer;
      transition:transform .12s ease, background .12s ease; outline:none;
      flex-shrink:0; width:40px; height:40px;
    }
    .${IG_STYLE_BTN}:hover, .${IG_STYLE_BTN2}:hover{
      background:rgba(0,0,0,0.05);
    }
    .${IG_STYLE_BTN} svg, .${IG_STYLE_BTN2} svg{
      width:24px; height:24px; fill:currentColor; display:block;
    }
    article .${IG_STYLE_BTN}, article .${IG_STYLE_BTN2} { color: inherit; }
  `;
    document.head.appendChild(style);

    let toastEl;
    function showToast(msg, ms = 1700) {
        if (!toastEl) {
            toastEl = document.createElement('div');
            toastEl.className = TOAST;
            document.body.appendChild(toastEl);
        }
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(showToast._t);
        showToast._t = setTimeout(() => toastEl.classList.remove('show'), ms);
    }

    let observerTimeout;
    const mo = new MutationObserver(() => {
        clearTimeout(observerTimeout);
        observerTimeout = setTimeout(tryAddButtons, OBSERVER_DEBOUNCE);
    });
    mo.observe(document.body, { childList: true, subtree: true });

    window.addEventListener('locationchange', tryAddButtons, false);
    (function (history) {
        const push = history.pushState, replace = history.replaceState;
        history.pushState = function () { const r = push.apply(this, arguments); window.dispatchEvent(new Event('locationchange')); return r; };
        history.replaceState = function () { const r = replace.apply(this, arguments); window.dispatchEvent(new Event('locationchange')); return r; };
    })(window.history);

    function getAllPostContainers() {
        const modal = Array.from(document.querySelectorAll('div[role="dialog"] article'));
        return modal.filter(el => el.isConnected);
    }

    function anchorForButtons(post) {
        let target = post;
        const candidates = post.querySelectorAll('div, section');
        for (const el of candidates) {
            const rect = el.getBoundingClientRect();
            if (rect.width > 200 && rect.height > 200 && el.querySelector('img, video')) { target = el; break; }
        }
        if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
        return target;
    }

    const LIKE_RE = /(Like|Unlike|Curtir|Descurtir)/i;
    const COMM_RE = /(Comment|Comentar)/i;
    const SHARE_RE = /(Share|Compartilhar post|Compartilhar)/i;
    const SAVE_RE = /(Save|Salvar)/i;

    function sectionHasActions(section) {
        const labels = Array.from(section.querySelectorAll('svg[aria-label]')).map(s => s.getAttribute('aria-label') || '');
        const like = labels.some(a => LIKE_RE.test(a));
        const comm = labels.some(a => COMM_RE.test(a));
        const share = labels.some(a => SHARE_RE.test(a));
        const save = labels.some(a => SAVE_RE.test(a));
        return ((like && comm && share) || (comm && share) || save);
    }

    function findIgActionBar(post) {
        const sections = Array.from(post.querySelectorAll('section')).filter(sec => sectionHasActions(sec));
        if (sections.length) return sections[sections.length - 1];
        const divs = Array.from(post.querySelectorAll('div')).filter(sec => sectionHasActions(sec));
        return divs[divs.length - 1] || null;
    }

    function findSaveSpan(actionBar) {
        const spans = Array.from(actionBar.children).filter(n => n.nodeType === 1);
        for (const sp of spans) {
            const svg = sp.querySelector('svg[aria-label]');
            if (!svg) continue;
            const label = svg.getAttribute('aria-label') || '';
            if (SAVE_RE.test(label)) return sp;
        }
        return null;
    }

    function mkSvgDownload() {
        const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        s.setAttribute('viewBox', '0 0 24 24');
        s.innerHTML = '<path d="M12 3a1 1 0 0 1 1 1v9.586l2.293-2.293a1 1 0 1 1 1.414 1.414l-4 4a1 1 0 0 1-1.414 0l-4-4A1 1 0 0 1 8.707 11.293L11 13.586V4a1 1 0 0 1 1-1zM5 20a1 1 0 1 1 0-2h14a1 1 0 1 1 0 2H5z"></path>';
        return s;
    }
    function mkSvgDownloadAll() {
        const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        s.setAttribute('viewBox', '0 0 24 24');
        s.innerHTML = '<path d="M7 3a1 1 0 0 1 1 1v6H6V4a1 1 0 0 1 1-1zm10 0a1 1 0 0 1 1 1v6h-2V4a1 1 0 0 1 1-1zM4 10h16v2H4v-2zm3.293 3.293 4 4a1 1 0 0 0 1.414 0l4-4-1.414-1.414L13 14.586V9h-2v5.586l-2.293-2.293-1.414 1.414zM5 20a1 1 0 1 1 0-2h14a1 1 0 1 1 0 2H5z"></path>';
        return s;
    }

    function removeFallbackOverlay(post) {
        const anchor = anchorForButtons(post);
        const overlay = anchor.querySelector(`.${BTN_WRAP}`);
        if (overlay) overlay.remove();
    }

    function ensureButtons(post) {
        const bar = findIgActionBar(post);
        if (bar) {
            removeFallbackOverlay(post);
            if (bar.querySelector(`.${BTN_WRAP_BAR}`)) return;
            
            const wrap = document.createElement('span');
            wrap.className = BTN_WRAP_BAR;

            const btnAll = document.createElement('button');
            btnAll.className = IG_STYLE_BTN2;
            btnAll.type = 'button';
            btnAll.title = 'Download all images in this carousel';
            btnAll.setAttribute('aria-label', 'Download all carousel images');
            btnAll.appendChild(mkSvgDownloadAll());
            btnAll.addEventListener('click', e => { e.stopPropagation(); downloadAllImagesSequential(post); });

            const btnOne = document.createElement('button');
            btnOne.className = IG_STYLE_BTN;
            btnOne.type = 'button';
            btnOne.title = 'Download visible image';
            btnOne.setAttribute('aria-label', 'Download visible image');
            btnOne.appendChild(mkSvgDownload());
            btnOne.addEventListener('click', e => { e.stopPropagation(); downloadVisibleImage(post); });

            wrap.appendChild(btnAll);
            wrap.appendChild(btnOne);

            const saveSpan = findSaveSpan(bar);
            if (saveSpan && saveSpan.parentElement === bar) {
                bar.insertBefore(wrap, saveSpan);
            } else {
                bar.appendChild(wrap);
            }
            return;
        }
        const anchor = anchorForButtons(post);
        if (anchor.querySelector(`.${BTN_WRAP}`)) return;
        const wrap = document.createElement('div');
        wrap.className = BTN_WRAP;
        ['pointerdown', 'mousedown', 'touchstart'].forEach(t => wrap.addEventListener(t, e => e.stopPropagation(), true));

        const bDownload = document.createElement('button');
        bDownload.type = 'button'; bDownload.textContent = 'Download';
        bDownload.title = 'Download visible image';
        bDownload.addEventListener('click', e => { e.stopPropagation(); downloadVisibleImage(post); });

        const bAll = document.createElement('button');
        bAll.type = 'button'; bAll.textContent = 'DL All';
        bAll.title = 'Download all images in this carousel';
        bAll.addEventListener('click', e => { e.stopPropagation(); downloadAllImagesSequential(post); });

        wrap.appendChild(bAll); wrap.appendChild(bDownload);
        anchor.prepend(wrap);
    }

    function tryAddButtons() {
        for (const post of getAllPostContainers()) {
            if (!post.querySelector('img, video')) continue;
            ensureButtons(post);
        }
    }

    function pickHttpFromSrcset(img) {
        if (!img.srcset) return null;
        const parts = img.srcset.split(',').map(p => p.trim());
        const last = parts[parts.length - 1] || '';
        const url = last.split(' ')[0] || '';
        return /^https?:/i.test(url) ? url : null;
    }
    function bestImageURL(img) {
        const httpFromSrcset = pickHttpFromSrcset(img);
        if (httpFromSrcset) return httpFromSrcset;
        if (img.currentSrc && /^https?:/i.test(img.currentSrc)) return img.currentSrc;
        if (img.src && /^https?:/i.test(img.src)) return img.src;
        return img.currentSrc || img.src || null;
    }
    function visibleImageInPost(post) {
        const medias = Array.from(post.querySelectorAll('img'));
        const vpW = window.innerWidth, vpH = window.innerHeight;
        
        const vis = medias.map(el => {
            const rect = el.getBoundingClientRect();
            const overlapW = Math.max(0, Math.min(rect.right, vpW) - Math.max(rect.left, 0));
            const overlapH = Math.max(0, Math.min(rect.bottom, vpH) - Math.max(rect.top, 0));
            const visibleArea = overlapW * overlapH;
            const totalArea = rect.width * rect.height;
            const visibilityRatio = totalArea > 0 ? visibleArea / totalArea : 0;
            return { el, rect, visibleArea, visibilityRatio };
        }).filter(x => x.rect.width > 50 && x.rect.height > 50 && x.visibilityRatio > 0.5);
        
        if (!vis.length) return null;
        vis.sort((a, b) => b.visibleArea - a.visibleArea);
        const el = vis[0].el;
        const url = bestImageURL(el);
        return url ? { url, el } : null;
    }

    function enableCollectGuards(enable) {
        IS_COLLECTING = enable;
        if (enable) {
            window.addEventListener('keydown', guardKeydown, true);
            window.addEventListener('keyup', guardKeydown, true);
            document.body.dataset._prevOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
        } else {
            window.removeEventListener('keydown', guardKeydown, true);
            window.removeEventListener('keyup', guardKeydown, true);
            document.body.style.overflow = document.body.dataset._prevOverflow || '';
        }
    }
    function guardKeydown(e) {
        if (!IS_COLLECTING) return;
        const k = e.key;
        if (k === 'Escape') {
            cancelCollection = true;
            e.stopPropagation(); e.preventDefault();
            return;
        }
        if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'j', 'k', 'J', 'K'].includes(k)) {
            e.stopPropagation(); e.preventDefault();
        }
    }

    function findNextButton(post) {
        const candidates = [
            'button[aria-label*="Next"]', 'button[aria-label*="Avançar"]', 'button[aria-label*="Siguiente"]', 'button[aria-label*="Próximo"]',
            'div[role="button"][aria-label*="Next"]', '[data-testid="carousel-arrow-next"]',
            'svg[aria-label="Next"], svg[aria-label="Avançar"], svg[aria-label="Siguiente"]'
        ];
        for (const sel of candidates) {
            const el = post.querySelector(sel);
            if (el) {
                const btn = el.closest('button,[role="button"]') || el;
                if (btn && getComputedStyle(btn).display !== 'none') return btn;
            }
        }
        const allButtons = Array.from(post.querySelectorAll('button, [role="button"]'));
        for (const btn of allButtons) {
            const rect = btn.getBoundingClientRect();
            if (rect.width > 20 && rect.height > 20 && rect.right > rect.left) {
                const svg = btn.querySelector('svg');
                if (svg && getComputedStyle(btn).position === 'absolute') return btn;
            }
        }
        return null;
    }
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    

    
    async function navigateNext(post) {
        const btn = findNextButton(post);
        if (btn && !btn.disabled) { btn.click(); return true; }
        return false;
    }
    function getCurrentImageKey(post) {
        const m = visibleImageInPost(post);
        if (!m) return null;
        const w = m.el.naturalWidth || 0, h = m.el.naturalHeight || 0;
        return `${m.url}#${w}x${h}`;
    }
    function waitForSlideChange(post, prevKey, timeoutMs = SLIDE_CHANGE_TIMEOUT) {
        const start = Date.now();
        return new Promise((resolve) => {
            const tick = () => {
                const key = getCurrentImageKey(post);
                if (key && key !== prevKey) return resolve(true);
                if (Date.now() - start > timeoutMs) return resolve(false);
                setTimeout(tick, SLIDE_CHECK_INTERVAL);
            };
            setTimeout(tick, SLIDE_INITIAL_DELAY);
        });
    }

    async function downloadBlobDirect(url, filename) {
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        try {
            const a = document.createElement('a');
            a.href = blobUrl; a.download = filename;
            document.body.appendChild(a); a.click(); a.remove();
        } finally {
            setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
        }
    }

    async function gmDownloadAny(url, name) {
        if (!url) throw new Error('Empty URL');
        if (/^blob:/i.test(url)) return downloadBlobDirect(url, name);
        if (typeof GM_download === 'function' && /^https?:/i.test(url)) {
            return new Promise((resolve, reject) => {
                try {
                    GM_download({
                        url, name, saveAs: false,
                        ontimeout: () => reject(new Error('GM_download timeout')),
                        onerror: () => reject(new Error('GM_download error')),
                        onload: () => resolve()
                    });
                } catch (e) { reject(e); }
            });
        }
        return downloadBlobDirect(url, name);
    }

    function detectImageExtension(url) {
        if (!url) return 'jpg';
        const match = url.match(/\.(jpg|jpeg|png|webp)/i);
        return match ? match[1].toLowerCase() : 'jpg';
    }

    function makeFilename(prefix, ext, url = null) {
        const now = new Date().toISOString().replace(/[:.]/g, '-');
        const id = (location.pathname.split('/').filter(Boolean)[1]) || 'post';
        const finalExt = ext || detectImageExtension(url);
        return `instagram-${id}-${prefix}-${now}.${finalExt}`;
    }

    async function downloadVisibleImage(post) {
        const img = visibleImageInPost(post);
        if (!img) { showToast('No visible image (video ignored)'); return; }
        try {
            await gmDownloadAny(img.url, makeFilename('visible', null, img.url));
            showToast('Image downloaded ✔');
        } catch (err) {
            console.error('Image download failed:', err);
            showToast('Failed to download image.');
        }
    }

    async function downloadAllImagesSequential(post) {
        if (IS_COLLECTING) return;
        cancelCollection = false;
        enableCollectGuards(true);
        showToast('Collecting images… (ESC to cancel)');
        const seen = new Set();
        let count = 0;
        try {
            for (let step = 0; step < MAX_CAROUSEL_ITEMS; step++) {
                if (cancelCollection) {
                    showToast(`Cancelled: ${count} image(s) downloaded`, 2000);
                    break;
                }
                const img = visibleImageInPost(post);
                if (img && !seen.has(img.url)) {
                    seen.add(img.url);
                    try {
                        const fname = makeFilename(`${String(count + 1).padStart(2, '0')}-image`, null, img.url);
                        await gmDownloadAny(img.url, fname);
                        count++;
                        showToast(`Downloaded ${count} image(s)… (ESC to cancel)`);
                    } catch (e) {
                        console.warn(`Failed to download image ${count + 1}:`, e);
                    }
                    await sleep(DOWNLOAD_DELAY);
                }
                const prevKey = getCurrentImageKey(post);
                const moved = await navigateNext(post);
                if (!moved) break;
                const changed = await waitForSlideChange(post, prevKey, SLIDE_CHANGE_TIMEOUT);
                if (!changed) break;
                await sleep(NAVIGATION_DELAY);
            }
            if (!cancelCollection) {
                showToast(`Done: ${count} image(s)`, 2000);
            }
        } catch (err) {
            console.error('Error while collecting images:', err);
            showToast('Error while collecting images.');
        } finally {
            enableCollectGuards(false);
            cancelCollection = false;
        }
    }

    document.addEventListener('keydown', (e) => {
        const tag = (e.target && (e.target.tagName || '')).toLowerCase();
        if (['input', 'textarea'].includes(tag) || e.isComposing) return;
        if (e.key.toLowerCase() === 'd' && !e.metaKey && !e.ctrlKey && !e.altKey) {
            const post = getClosestPostUnderPointerOrVisible();
            if (!post) return;
            e.preventDefault();
            if (e.shiftKey) downloadAllImagesSequential(post);
            else downloadVisibleImage(post);
        }
    }, true);

    function getClosestPostUnderPointerOrVisible() {
        return document.querySelector('div[role="dialog"] article');
    }

    tryAddButtons();
})();
