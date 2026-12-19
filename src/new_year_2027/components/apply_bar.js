// SPの画面下の固定申込帯
// - 押すと、いま画面の中央に一番近い申込CTAへスクロールする
// - 申込CTAが画面に出ているあいだは帯を下へ隠し、CTAが消えたら上へ戻す
// CSSの scroll-behavior: smooth だけでは機種によって一瞬で移動するため、JSでスクロールを動かす
//
// 誤って押したときのために、移動し終えたら帯の上に「元の位置に戻る」ボタンを出す。
// 押すと帯を押した位置まで戻る。自分でスクロールして離れたら、ボタンは消える。

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// 戻るボタンを出すのは、ある程度（画面の半分以上）移動したときだけ
const MIN_DISTANCE_RATIO = 0.5;
// 移動先からこれ以上スクロールして離れたら、戻るボタンを消す（px）
const HIDE_AFTER_SCROLL = 240;

const reducedMotion = () =>
    matchMedia('(prefers-reduced-motion: reduce)').matches;

// 画面の中央より下にある申込CTAのうち、一番近いもの。
// 下になければ、いちばん下のCTAを選ぶ（通り過ぎたCTAへは戻さない）
function nearestCta(ctas) {
    const mid = scrollY + innerHeight / 2;
    const shown = ctas.filter(
        (cta) => getComputedStyle(cta).display !== 'none'
    );
    const centerOf = (cta) => {
        const rect = cta.getBoundingClientRect();
        return scrollY + rect.top + rect.height / 2;
    };
    const ahead = shown.filter((cta) => centerOf(cta) >= mid - 40);
    const pool = ahead.length ? ahead : shown;
    let best = null;
    let bestDist = Infinity;
    pool.forEach((cta) => {
        const dist = Math.abs(centerOf(cta) - mid);
        if (dist < bestDist) {
            bestDist = dist;
            best = cta;
        }
    });
    return best;
}

// 移動先の要素が、画面下の固定帯を除いた範囲の中央に来る位置
function targetY(target, bar) {
    const root = document.documentElement;
    const visible = innerHeight - bar.offsetHeight;
    const rect = target.getBoundingClientRect();
    const y = scrollY + rect.top - (visible - rect.height) / 2;
    return Math.max(0, Math.min(y, root.scrollHeight - innerHeight));
}

/**
 * y の位置までスクロールする。最後まで動いたら onDone を呼ぶ
 * （途中で画面を触って止めたときは呼ばない）
 */
function scrollToY(y, onDone) {
    const root = document.documentElement;
    const startY = scrollY;
    const distance = y - startY;

    if (reducedMotion()) {
        scrollTo(0, y);
        onDone?.();
        return;
    }

    const duration = Math.min(1200, Math.max(600, Math.abs(distance) * 0.15));
    let startTime = null;
    let frame = 0;

    const cleanup = () => {
        root.style.scrollBehavior = '';
        removeEventListener('wheel', interrupt);
        removeEventListener('touchstart', interrupt);
    };
    // スクロール中に画面を触ったら、利用者の操作を優先して止める
    const interrupt = () => {
        cancelAnimationFrame(frame);
        cleanup();
    };
    addEventListener('wheel', interrupt, { passive: true });
    addEventListener('touchstart', interrupt, { passive: true });

    // 1フレームずつの移動に CSS の smooth が重ならないよう、スクロール中だけ外す
    root.style.scrollBehavior = 'auto';

    const step = (now) => {
        startTime ??= now;
        const t = Math.min(1, (now - startTime) / duration);
        scrollTo(0, startY + distance * easeInOut(t));
        if (t < 1) {
            frame = requestAnimationFrame(step);
        } else {
            cleanup();
            onDone?.();
        }
    };
    frame = requestAnimationFrame(step);
}

export default function initApplyBar(selector = '.apply-bar') {
    const bar = document.querySelector(selector);
    const link = bar?.querySelector('a[href^="#"]');
    const ctas = [...document.querySelectorAll('[data-apply-cta]')];
    if (!link || !ctas.length) return;
    // 戻るボタンは帯の外にある（帯が隠れても画面に残すため）
    const back = document.querySelector('.apply-bar__back');

    let returnY = null; // 戻る先（帯を押したときの位置）
    let arrivedY = 0; // 移動し終えた位置

    const hideBack = () => {
        returnY = null;
        back?.classList.remove('is-visible');
        removeEventListener('scroll', onScroll);
    };

    // 移動先から自分でスクロールして離れたら、戻るボタンを消す
    const onScroll = () => {
        if (Math.abs(scrollY - arrivedY) > HIDE_AFTER_SCROLL) hideBack();
    };

    const showBack = (fromY) => {
        if (!back) return;
        returnY = fromY;
        arrivedY = scrollY;
        back.classList.add('is-visible');
        addEventListener('scroll', onScroll, { passive: true });
    };

    // 申込CTAが1つでも画面に入っていたら帯を隠す
    const visible = new Set();
    const syncBar = () => {
        const hide = visible.size > 0;
        bar.classList.toggle('is-hidden', hide);
        bar.setAttribute('aria-hidden', String(hide));
    };
    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) visible.add(entry.target);
                else visible.delete(entry.target);
            });
            syncBar();
        },
        // 帯の高さぶん下を除いて、CTAが帯の上に見えたら「表示中」とする
        { rootMargin: '0px 0px -72px 0px', threshold: 0.15 }
    );
    ctas.forEach((cta) => observer.observe(cta));

    link.addEventListener('click', (e) => {
        e.preventDefault();
        const target = nearestCta(ctas);
        if (!target) return;
        hideBack();
        const fromY = scrollY;
        const toY = targetY(target, bar);
        const farEnough =
            Math.abs(toY - fromY) > innerHeight * MIN_DISTANCE_RATIO;
        scrollToY(toY, () => {
            if (farEnough) showBack(fromY);
        });
    });

    back?.addEventListener('click', () => {
        const y = returnY;
        hideBack();
        if (y !== null) scrollToY(y);
    });
}
