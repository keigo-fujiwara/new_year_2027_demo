/**
 * 横スクロールできる枠を、自動で少しずつ流す（指・トラックパッドでのスクロールにも対応）
 *
 * 前提: scroller（overflow-x: auto の枠）の中に、同じ内容のリストが2つ横に並んでいる（marquee.js が用意）。
 * 1つ目と2つ目のリストの開始位置の差（period）だけスクロール位置をずらしても見た目は同じなので、
 * 端に近づいたら period 分だけ位置を戻し、途切れずに繰り返す。
 *
 * CSSアニメーションで大きな帯ごと動かす方法は、iPhoneのSafariで描画が追いつかず
 * 途中が空白になることがあるため、こちらはスクロール位置だけを動かす。
 *
 * - 指で触っている間・スクロールの慣性が残っている間は自動スクロールを止める
 * - 操作が終わって RESUME_DELAY ミリ秒経ったら、その位置から再開する
 * - 画面外にあるときは止める。「視差効果を減らす」設定では自動では動かさない
 */
const RESUME_DELAY = 1500;

export default function startAutoScroll(scroller, lists, speed) {
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

    // 1セット分の長さ（2つ目のリストの開始位置 - 1つ目の開始位置）
    const period = () => lists[1].offsetLeft - lists[0].offsetLeft;

    // 前後どちらにもスクロールできるよう、左右に余裕を残した範囲 [low, high] に位置を保つ
    // （位置 x と x ± period は同じ見た目なので、範囲を出たら period 分ずらす）
    const wrap = (x) => {
        const p = period();
        if (p <= 0) return x;
        const margin = scroller.clientWidth / 2;
        if (x < margin) return x + p;
        if (x > p + margin) return x - p;
        return x;
    };

    let pos = period(); // 2つ目のリストの先頭（1つ目の先頭と同じ見た目）から始める
    scroller.scrollLeft = pos;

    let touching = false;
    let lastUserAt = -Infinity;
    let visible = true;
    let lastTime = null;

    const markUser = () => {
        lastUserAt = performance.now();
    };

    scroller.addEventListener(
        'touchstart',
        () => {
            touching = true;
            markUser();
        },
        { passive: true }
    );
    const endTouch = () => {
        touching = false;
        markUser();
    };
    scroller.addEventListener('touchend', endTouch, { passive: true });
    scroller.addEventListener('touchcancel', endTouch, { passive: true });
    // マウスでのクリック・キーボード操作、横向きのホイール（トラックパッド）も操作とみなす
    scroller.addEventListener('pointerdown', markUser, { passive: true });
    scroller.addEventListener('keydown', markUser);
    scroller.addEventListener(
        'wheel',
        (e) => {
            if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) markUser();
        },
        { passive: true }
    );

    const userActive = () =>
        touching || performance.now() - lastUserAt < RESUME_DELAY;

    // 操作中（慣性を含む）のスクロール：操作の時間を延ばし、範囲を出たら同じ見た目の位置へ戻す
    scroller.addEventListener(
        'scroll',
        () => {
            if (!userActive()) return; // 自動スクロールによるもの
            markUser();
            const x = scroller.scrollLeft;
            const wrapped = wrap(x);
            if (wrapped !== x) scroller.scrollLeft = wrapped;
        },
        { passive: true }
    );

    if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
        }).observe(scroller);
    }

    const tick = (now) => {
        const dt = lastTime === null ? 0 : Math.min(now - lastTime, 100);
        lastTime = now;

        if (userActive()) {
            // 操作が終わったら、その位置から続ける
            pos = scroller.scrollLeft;
        } else if (visible && !reducedMotion.matches) {
            pos = wrap(pos + (speed * dt) / 1000);
            scroller.scrollLeft = pos;
        }
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    // 画面幅が変わってリストの長さが変わったら、範囲内に収め直す
    return {
        refresh() {
            pos = wrap(scroller.scrollLeft);
            scroller.scrollLeft = pos;
        },
    };
}
