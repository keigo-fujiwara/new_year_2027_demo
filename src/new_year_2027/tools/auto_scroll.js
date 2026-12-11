/**
 * 横スクロールできる枠を、自動で少しずつ流す（指・トラックパッドでのスクロールにも対応）
 *
 * 前提: scroller（overflow-x: auto の枠）の中に、同じ内容のリストが2つ横に並んでいる（marquee.js が用意）。
 * 1つ目と2つ目のリストの開始位置の差（period）だけスクロール位置をずらしても見た目は同じなので、
 * 位置を「左右に同じだけ余裕のある範囲（band）」に保ち、範囲を出たら period 分ずらして途切れずに繰り返す。
 *
 * CSSアニメーションで大きな帯ごと動かす方法は、iPhoneのSafariで描画が追いつかず
 * 途中が空白になることがあるため、こちらはスクロール位置だけを動かす。
 *
 * - 指で触っている間・慣性スクロール中は自動スクロールを止め、位置の書き換えもしない
 *   （iPhoneのSafariは慣性スクロール中に書き換えると、スクロールがぶつかって空白が出たり位置が飛んだりする）
 * - 慣性スクロール中かどうかは、毎フレーム実際のスクロール位置を見て判断する
 *   （iPhoneのSafariは慣性中の scroll イベントを間引くため、イベントだけでは止まったと誤判定する）
 * - 位置が RESUME_DELAY ミリ秒動かなければ止まったとみなし、
 *   その位置を範囲内に収め直して、すぐに自動スクロールを再開する
 * - 画面外にあるときは止める。「視差効果を減らす」設定では自動では動かさない
 */
const RESUME_DELAY = 150;

export default function startAutoScroll(scroller, lists, speed) {
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

    // 1セット分の長さ（2つ目のリストの開始位置 - 1つ目の開始位置）
    const period = () => lists[1].offsetLeft - lists[0].offsetLeft;

    // 位置を保つ範囲 [low, low + period)。左右の余裕（スクロールできる残り）が同じになるよう中央に置く
    const wrap = (x) => {
        const p = period();
        if (p <= 0) return x;
        const max = scroller.scrollWidth - scroller.clientWidth;
        const low = Math.max(0, (max - p) / 2);
        while (x < low) x += p;
        while (x >= low + p) x -= p;
        return x;
    };

    let pos = wrap(period()); // 2つ目のリストの先頭（1つ目の先頭と同じ見た目）から始める
    scroller.scrollLeft = pos;
    let prevLeft = scroller.scrollLeft; // 前のフレームの終わりのスクロール位置

    let touching = false;
    let lastUserAt = -Infinity;
    let wasActive = false;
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

    // 操作中（慣性を含む）のスクロールは、止まるまで操作中とみなす
    scroller.addEventListener(
        'scroll',
        () => {
            if (userActive()) markUser();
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

        // 前のフレームから自分以外（指・慣性）が位置を動かしていたら、操作中とみなす
        if (Math.abs(scroller.scrollLeft - prevLeft) > 1) markUser();

        if (userActive()) {
            wasActive = true;
        } else {
            if (wasActive) {
                // 操作が終わった：止まった位置を範囲内に収め直し、そこから続ける
                wasActive = false;
                pos = wrap(scroller.scrollLeft);
                if (Math.abs(pos - scroller.scrollLeft) > 1) {
                    scroller.scrollLeft = pos;
                }
            }
            if (visible && !reducedMotion.matches) {
                pos = wrap(pos + (speed * dt) / 1000);
                scroller.scrollLeft = pos;
            }
        }
        prevLeft = scroller.scrollLeft;
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    // 画面幅が変わってリストの長さが変わったら、範囲内に収め直す
    return {
        refresh() {
            pos = wrap(scroller.scrollLeft);
            scroller.scrollLeft = pos;
            prevLeft = scroller.scrollLeft;
        },
    };
}
