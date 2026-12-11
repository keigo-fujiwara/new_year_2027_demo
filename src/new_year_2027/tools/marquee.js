/**
 * 無限スライド（marquee）の補助
 *
 * 前提のHTML: [data-marquee] の中に同じ内容のリストを2つ並べ、CSSで -50% まで流してループさせる。
 * data-marquee="scroll" のときは、CSSアニメーションではなく親要素（横スクロールの枠）の
 * スクロール位置を動かして流す（指でのスクロールに対応。auto_scroll.js）。
 *   <div class="xxx__track" data-marquee data-marquee-speed="40">
 *       <ul>...</ul>
 *       <ul aria-hidden="true">...</ul>
 *   </div>
 *
 * リスト1つ分の長さが画面幅より短いと、ループの途中で右端に空白が出る。
 * そこで画面幅を超えるまで中身を継ぎ足し、長さに合わせて速度（px/秒）が一定になるよう
 * アニメーション時間（--marquee-duration）を設定する。
 *
 * 計測はCSS・フォント・画像の読み込みが終わってから行う。
 * CSSが当たる前に測ると、リストが横並びにならず幅を誤って測り、
 * 継ぎ足しすぎて（最大66枚）流れる速さが約20倍になる（Safariのキャッシュなし初回表示で発生）。
 * 継ぎ足した後もリストの幅が変われば時間だけ計算し直し、画面幅が変わったら継ぎ足しからやり直す。
 */
import startAutoScroll from './auto_scroll.js?v=20261211094811';

const DEFAULT_SPEED = 40; // px/秒
const MAX_REPEAT = 10;
const SCROLL_ROOM = 1500; // スクロール方式で左右に残す余裕（px）

/** リスト内の画像の読み込みを待つ（幅が確定してから測るため） */
function waitImages(root) {
    const imgs = [...root.querySelectorAll('img')];
    return Promise.all(
        imgs.map((img) =>
            img.complete
                ? Promise.resolve()
                : new Promise((resolve) => {
                      img.addEventListener('load', resolve, { once: true });
                      img.addEventListener('error', resolve, { once: true });
                  })
        )
    );
}

/** ページの読み込み完了（CSSの適用を含む）を待つ */
function waitPageLoad() {
    return document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise((resolve) =>
              window.addEventListener('load', resolve, { once: true })
          );
}

/** 継ぎ足し用の複製（読み上げ・フォーカス対象から外す） */
function cloneForFill(item) {
    const clone = item.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    clone.setAttribute('data-marquee-fill', '');
    clone.querySelectorAll('img').forEach((img) => {
        img.alt = '';
        img.removeAttribute('loading');
    });
    // ボタン・リンクはTabキーで止まらないようにする（クリックは有効のまま）
    clone.querySelectorAll('button, a').forEach((el) => {
        el.tabIndex = -1;
    });
    return clone;
}

function setup(track) {
    const lists = [...track.children];
    if (lists.length < 2) return;
    const originals = [...lists[0].children];
    const speed = Number(track.dataset.marqueeSpeed) || DEFAULT_SPEED;
    const scrollMode = track.dataset.marquee === 'scroll';
    // 1セットの長さの目標。CSS方式は画面幅を少し超えれば足りる。
    // スクロール方式は指で強く弾いても端に当たらないよう、左右それぞれに SCROLL_ROOM 以上の余裕を残す
    // （余裕 = (1セットの長さ - 画面幅) / 2。auto_scroll.js）
    const targetWidth = () =>
        scrollMode
            ? Math.max(
                  window.innerWidth * 2,
                  window.innerWidth + SCROLL_ROOM * 2
              )
            : window.innerWidth * 1.1;
    let autoScroll = null;

    /** リスト1つ分の長さから、一定の速さになるアニメーション時間を設定する */
    const updateDuration = () => {
        const distance = lists[0].getBoundingClientRect().width;
        if (distance <= 0) return;
        track.style.setProperty(
            '--marquee-duration',
            `${Math.max(distance / speed, 10)}s`
        );
    };

    let filled = false;

    const fill = () => {
        filled = false;
        // 一旦元の状態に戻してから測り直す
        lists.forEach((list) => {
            list.querySelectorAll('[data-marquee-fill]').forEach((el) =>
                el.remove()
            );
        });

        // CSSが当たっていない（横並びになっていない）ときは測らない
        // （CSSが当たってリストの幅が変わったら、下の ResizeObserver から測り直す）
        if (getComputedStyle(lists[0]).display !== 'flex') return;

        // 元のカード1セット分の幅から、目標の長さに届く継ぎ足し回数を先に決める
        const setWidth = lists[0].scrollWidth;
        if (setWidth <= 0) return;
        const target = targetWidth();
        const repeat = Math.min(
            Math.max(Math.ceil(target / setWidth) - 1, 0),
            MAX_REPEAT
        );

        lists.forEach((list) => {
            const frag = document.createDocumentFragment();
            for (let i = 0; i < repeat; i++) {
                originals.forEach((item) =>
                    frag.appendChild(cloneForFill(item))
                );
            }
            list.appendChild(frag);
        });

        filled = true;
        if (!scrollMode) {
            updateDuration();
        } else if (autoScroll) {
            autoScroll.refresh();
        } else {
            autoScroll = startAutoScroll(track.parentElement, lists, speed);
        }
    };

    Promise.all([
        waitPageLoad(),
        document.fonts ? document.fonts.ready : null,
        waitImages(lists[0]),
    ]).then(() => {
        fill();
        // 継ぎ足した後に幅が変わっても（フォント・画像の遅れなど）速さを保つ
        // 測れなかったとき（CSSがまだ当たっていない）は、幅が変わった時点で測り直す
        if ('ResizeObserver' in window) {
            new ResizeObserver(() => {
                if (!filled) fill();
                else if (!scrollMode) updateDuration();
            }).observe(lists[0]);
        }
    });

    let lastWidth = window.innerWidth;
    let timer = null;
    window.addEventListener('resize', () => {
        if (window.innerWidth === lastWidth) return; // SPのアドレスバー伸縮では再計算しない
        lastWidth = window.innerWidth;
        clearTimeout(timer);
        timer = setTimeout(fill, 200);
    });
}

export default function initMarquee(selector = '[data-marquee]') {
    document.querySelectorAll(selector).forEach(setup);
}
