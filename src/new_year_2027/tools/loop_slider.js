/**
 * 途切れずに流れ続けるスライド（指・マウスでのドラッグ、トラックパッドの横スクロールにも対応）
 *
 * 前提のHTML:
 *   <div class="xxx__slider" data-loop-slider data-loop-speed="40">  ← 表示枠（overflow: hidden）
 *       <div class="xxx__track"><ul>...</ul></div>                    ← ul を横に動かす
 *   </div>
 *
 * 大きな帯を丸ごと動かしたりスクロールさせたりすると、スマホ（iPhoneなど）で描画が追いつかず
 * 空白になるため、カードは元の枚数だけ並べて少しずつ左へ動かし、
 * 左端から見えなくなったカードを右端へ付け替えて繰り返す（右へ戻すときは逆）。
 *
 * - 自動で speed（px/秒）ずつ左へ流れる。画面外のとき・「視差効果を減らす」設定では止める
 * - 指で触っている間は止まり、横にドラッグすると動かせる。離すと勢いを残して滑り、止まったらすぐ再開
 * - 縦のスワイプはページのスクロールのまま（touch-action: pan-y）
 * - ドラッグした後の「クリック」は無視する（カードのモーダルが開かないように）
 */
const DEFAULT_SPEED = 40; // px/秒
const DRAG_THRESHOLD = 6; // これ以上動いたらドラッグとみなす（px）
const FRICTION = 0.95; // 離した後の勢いの減り方（1フレーム = 約16.7ms あたり）
const MIN_VELOCITY = 0.02; // これより遅くなったら勢いを止める（px/ms）
const WHEEL_RESUME = 150; // 横ホイールの後、自動で流れ始めるまで（ms）

/** 枚数が足りないときの継ぎ足し用の複製（読み上げ・フォーカス対象から外す） */
function cloneForFill(item) {
    const clone = item.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    clone.setAttribute('data-loop-fill', '');
    clone.querySelectorAll('img').forEach((img) => {
        img.alt = '';
        img.removeAttribute('loading');
    });
    clone.querySelectorAll('button, a').forEach((el) => {
        el.tabIndex = -1;
    });
    return clone;
}

function setup(viewport) {
    const list = viewport.querySelector('ul');
    if (!list || !list.children.length) return;
    const originals = [...list.children];
    const speed = Number(viewport.dataset.loopSpeed) || DEFAULT_SPEED;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

    let offset = 0; // ul の横位置（px、0以下）
    let velocity = 0; // 離した後の勢い（px/ms）
    let held = false; // 指・マウスで押している間
    let lastWheelAt = -Infinity;
    let visible = true;

    const gap = () => parseFloat(getComputedStyle(list).columnGap) || 0;

    // 画面幅 + カード2枚分に届くまで、元のカードを継ぎ足す（左右どちらへ動かしても端が見えないように）
    const ensureFill = () => {
        list.querySelectorAll('[data-loop-fill]').forEach((el) => el.remove());
        const g = gap();
        const setWidth = originals.reduce((w, el) => w + el.offsetWidth + g, 0);
        const maxItem = Math.max(...originals.map((el) => el.offsetWidth)) + g;
        if (setWidth <= 0) return;
        const need = viewport.clientWidth + maxItem * 2;
        // 付け替えで並びが回っていても順番が続くよう、今の最後のカードの次から継ぎ足す
        const n = originals.length;
        const start = originals.indexOf(list.lastElementChild) + 1;
        for (let w = setWidth; w < need; w += setWidth) {
            for (let k = 0; k < n; k++) {
                list.appendChild(cloneForFill(originals[(start + k) % n]));
            }
        }
    };

    // 左端から出たカードを右端へ、右へ戻しすぎたら右端のカードを左端へ付け替える
    const recycle = () => {
        const g = gap();
        let first = list.firstElementChild;
        while (first && -offset >= first.offsetWidth + g) {
            offset += first.offsetWidth + g;
            list.appendChild(first);
            first = list.firstElementChild;
        }
        while (offset > 0) {
            const last = list.lastElementChild;
            offset -= last.offsetWidth + g;
            list.insertBefore(last, list.firstElementChild);
        }
    };

    const render = () => {
        list.style.transform = `translate3d(${offset}px, 0, 0)`;
    };

    // ---------- ドラッグ（指・マウス） ----------
    let pointerId = null;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastT = 0;
    let suppressClick = false;

    viewport.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || pointerId !== null) return;
        pointerId = e.pointerId;
        dragging = false;
        held = true;
        velocity = 0;
        startX = lastX = e.clientX;
        startY = e.clientY;
        lastT = e.timeStamp;
    });

    viewport.addEventListener('pointermove', (e) => {
        if (e.pointerId !== pointerId) return;
        if (!dragging) {
            const tx = e.clientX - startX;
            const ty = e.clientY - startY;
            if (Math.abs(tx) < DRAG_THRESHOLD && Math.abs(ty) < DRAG_THRESHOLD)
                return;
            // 縦の動きのほうが大きければページのスクロールに任せる
            if (Math.abs(tx) <= Math.abs(ty)) {
                endPointer();
                return;
            }
            dragging = true;
            viewport.classList.add('is-dragging');
            viewport.setPointerCapture?.(pointerId);
        }
        const dx = e.clientX - lastX;
        const dt = e.timeStamp - lastT;
        offset += dx;
        if (dt > 0) velocity = 0.8 * (dx / dt) + 0.2 * velocity;
        lastX = e.clientX;
        lastT = e.timeStamp;
        recycle();
        render();
    });

    const endPointer = (e) => {
        if (dragging) {
            // 少し止めてから離したときは、勢いを残さない
            if (e && e.timeStamp - lastT > 80) velocity = 0;
            suppressClick = true;
            setTimeout(() => {
                suppressClick = false;
            }, 50);
        } else {
            velocity = 0;
        }
        pointerId = null;
        dragging = false;
        held = false;
        viewport.classList.remove('is-dragging');
    };
    viewport.addEventListener('pointerup', (e) => {
        if (e.pointerId === pointerId) endPointer(e);
    });
    viewport.addEventListener('pointercancel', (e) => {
        if (e.pointerId === pointerId) endPointer(e);
    });

    // ドラッグした後のクリックは無視する（モーダルの処理より先に止める）
    viewport.addEventListener(
        'click',
        (e) => {
            if (!suppressClick) return;
            e.preventDefault();
            e.stopPropagation();
        },
        true
    );

    // ---------- トラックパッドの横スクロール ----------
    viewport.addEventListener(
        'wheel',
        (e) => {
            if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
            e.preventDefault(); // ブラウザの「戻る」スワイプにしない
            offset -= e.deltaX;
            velocity = 0;
            lastWheelAt = performance.now();
            recycle();
            render();
        },
        { passive: false }
    );

    if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
        }).observe(viewport);
    }

    // ---------- 毎フレームの動き ----------
    let lastTime = null;
    const tick = (now) => {
        const dt = lastTime === null ? 0 : Math.min(now - lastTime, 100);
        lastTime = now;

        if (!held && visible) {
            if (Math.abs(velocity) > MIN_VELOCITY) {
                // 離した後の勢いで滑る
                offset += velocity * dt;
                velocity *= FRICTION ** (dt / 16.7);
            } else {
                velocity = 0;
                const wheeling = now - lastWheelAt < WHEEL_RESUME;
                if (!wheeling && !reducedMotion.matches) {
                    offset -= (speed * dt) / 1000;
                }
            }
            recycle();
            render();
        }
        requestAnimationFrame(tick);
    };

    ensureFill();
    render();
    requestAnimationFrame(tick);

    // 画面幅が変わったら、継ぎ足しの枚数を計算し直す
    let lastWidth = window.innerWidth;
    window.addEventListener('resize', () => {
        if (window.innerWidth === lastWidth) return; // SPのアドレスバー伸縮では計算し直さない
        lastWidth = window.innerWidth;
        ensureFill();
        recycle();
        render();
    });
    // フォント・画像の読み込みでカードの幅が変わることがあるため、読み込み後にも計算し直す
    if (document.readyState !== 'complete') {
        window.addEventListener(
            'load',
            () => {
                ensureFill();
                recycle();
                render();
            },
            { once: true }
        );
    }
}

export default function initLoopSlider(selector = '[data-loop-slider]') {
    document.querySelectorAll(selector).forEach(setup);
}
