/**
 * 無料体験講座・無料イベント講座の詳細モーダル
 * - 講座カード（[data-course]）をタップすると <dialog> を開く
 * - 講座の説明・作品は data/courses.json、日程は data/schedule.json から描画
 *   （courses.json の scheduleEvents と schedule.json の events[].name を突き合わせる）
 * - ×ボタン / 背景クリック / Escキーで閉じる
 * - 作品画像は開く前に読み込んでおく（カードに触れた時点＋ページ表示後の空き時間）
 */
import {
    loadSchedule,
    loadCourses,
    getDow,
    escapeHtml,
} from '../tools/schedule_data.js?v=20261218060313';

/**
 * "2/23" → 「2月」「23日」「(火祝)」
 * 月・日・曜日を別の枠に入れ、行・校舎をまたいで縦位置を揃える
 */
function renderDate(md, data) {
    const [m, d] = md.split('/');
    const dow = getDow(data.year, md, data.holidays || []);
    return `<span class="course-modal__month">${Number(m)}月</span><span class="course-modal__day">${Number(d)}日</span><span class="course-modal__dow">(${dow.label})</span>`;
}

/** "14:00-16:00" → "14:00 - 16:00" */
const formatTime = (time) => time.replace(/\s*-\s*/, ' - ');

function renderWorks(course) {
    return course.works
        .map((work) =>
            work.src
                ? `<img class="course-modal__work${work.fit === 'contain' ? ' course-modal__work--contain' : ''}" src="${escapeHtml(work.src)}" alt="${escapeHtml(work.alt)}" decoding="async" />`
                : '<div class="course-modal__work course-modal__work--placeholder" aria-hidden="true"></div>'
        )
        .join('');
}

/**
 * 文字列か、行の区切りごとの配列を HTML にする
 * 配列は1行ずつ span で包み、SPで改行する（PCは sep でつないで続けて表示）
 */
function spLines(text, sep = '') {
    return Array.isArray(text)
        ? text
              .map(
                  (line) =>
                      `<span class="course-modal__sp-line">${escapeHtml(line)}</span>`
              )
              .join(sep)
        : escapeHtml(text ?? '');
}

/**
 * 文の最後の数文字を改行させないまとまりにする
 * 最後の行に「す。」のような1〜2文字だけが残るのを防ぐ（画面幅によらず、最後の行は6文字以上になる）
 */
const TAIL_CHARS = 6;
function noOrphan(text) {
    const chars = Array.from(text ?? '');
    if (chars.length <= TAIL_CHARS * 2) return escapeHtml(text ?? '');
    const head = chars.slice(0, -TAIL_CHARS).join('');
    const tail = chars.slice(-TAIL_CHARS).join('');
    return `${escapeHtml(head)}<span class="course-modal__tail">${escapeHtml(tail)}</span>`;
}

/**
 * 説明文・紹介文の1段落を HTML にする
 * - 文字列：そのまま（最後の行が短くなりすぎないようにする）
 * - 配列：SPで読みやすいよう、要素を1つずつのまとまり（2〜3行）に分けて表示する（PCは続けて1段落）
 *   要素が配列のときは、まとまりの中を1行ずつ改行する（spLines）
 */
function paragraph(p) {
    if (!Array.isArray(p)) return noOrphan(p);
    return p
        .map(
            (chunk) =>
                `<span class="course-modal__sp-chunk">${Array.isArray(chunk) ? spLines(chunk) : noOrphan(chunk)}</span>`
        )
        .join('');
}

/** セミナーのテーマ（theme）と登壇講師（speakers）。どちらもない講座は空文字 */
function renderExtra(course) {
    const parts = [];
    if (course.theme) {
        const { title, sub, format } = course.theme;
        // title・sub は文字列か、行の区切りごとの配列（配列はSPで1つずつ改行する）
        const subHtml = spLines(sub, ' ');
        // テーマ名のかぎかっこはPCだけに付ける（SPは外して2行で見せる）
        const titleHtml = `<span class="course-modal__theme-quote">「</span>${spLines(title)}<span class="course-modal__theme-quote">」</span>`;
        parts.push(`
            <div class="course-modal__theme">
                <p class="course-modal__theme-title">${titleHtml}</p>
                ${subHtml ? `<p class="course-modal__theme-sub">${subHtml}</p>` : ''}
                ${format ? `<p class="course-modal__theme-format">${escapeHtml(format)}</p>` : ''}
            </div>`);
    }
    if (course.speakers?.length) {
        const cards = course.speakers
            .map(
                (sp) => `
                <li class="course-modal__speaker">
                    <img class="course-modal__speaker-photo" src="${escapeHtml(sp.photo)}" alt="${escapeHtml(sp.name)} 氏" decoding="async" />
                    <div class="course-modal__speaker-body">
                        <p class="course-modal__speaker-name">${escapeHtml(sp.name)}<span class="course-modal__speaker-hon"> 氏</span></p>
                        <p class="course-modal__speaker-titles">${sp.titles.map(escapeHtml).join('<br />')}</p>
                        ${sp.bio.map((b) => `<p class="course-modal__speaker-bio">${paragraph(b)}</p>`).join('')}
                    </div>
                </li>`
            )
            .join('');
        parts.push(`
            <h3 class="course-modal__subtitle">登壇講師紹介</h3>
            <ul class="course-modal__speakers">${cards}</ul>`);
    }
    return parts.join('');
}

function renderSchedule(course, data) {
    const areas = data.campuses
        .map((campus) => {
            const items = data.items.filter(
                (item) =>
                    item.campus === campus.key &&
                    item.events.some((ev) =>
                        course.scheduleEvents.includes(ev.name)
                    )
            );
            if (!items.length) return '';
            const rows = items
                .map(
                    (item) =>
                        `<li>${renderDate(item.date, data)}<span class="course-modal__time">${escapeHtml(formatTime(item.time))}</span></li>`
                )
                .join('');
            return `
                <div class="course-modal__area">
                    <p class="course-modal__area-name">${escapeHtml(campus.label || campus.area)}</p>
                    <ul class="course-modal__dates">${rows}</ul>
                </div>`;
        })
        .join('');
    return areas || '<p class="course-modal__empty">日程は近日公開予定です</p>';
}

export default async function initCourseModal(modalSelector = '#course-modal') {
    const modal = document.querySelector(modalSelector);
    const triggers = document.querySelectorAll('[data-course]');
    if (!modal || !triggers.length || typeof modal.showModal !== 'function')
        return;

    let courses = [];
    try {
        courses = await loadCourses();
    } catch (err) {
        console.error('[course_modal] 講座データの読み込みに失敗しました', err);
        return;
    }

    const $ = (sel) => modal.querySelector(sel);
    let lastTrigger = null;

    // 作品画像の先読み（モーダルを開いたときにすぐ表示されるよう、ブラウザのキャッシュに入れておく）
    const preloaded = new Set();
    const preload = (course) => {
        // 作品画像に加えて、登壇講師の写真も先読みする
        const srcs = [
            ...(course?.works ?? []),
            ...(course?.speakers ?? []).map((sp) => ({ src: sp.photo })),
        ];
        srcs.forEach(({ src }) => {
            if (!src || preloaded.has(src)) return;
            preloaded.add(src);
            const img = new Image();
            img.decoding = 'async';
            img.src = src;
        });
    };
    const preloadById = (courseId) =>
        preload(courses.find((c) => c.id === courseId));

    // ページの読み込みが終わり、ブラウザの手が空いたら全講座分を読み込む
    const preloadAll = () => {
        const run = () => courses.forEach(preload);
        if ('requestIdleCallback' in window) {
            requestIdleCallback(run, { timeout: 3000 });
        } else {
            setTimeout(run, 1500);
        }
    };
    if (document.readyState === 'complete') preloadAll();
    else window.addEventListener('load', preloadAll, { once: true });

    const open = async (courseId, trigger) => {
        const course = courses.find((c) => c.id === courseId);
        if (!course) return;
        lastTrigger = trigger;

        $('.course-modal__title').textContent = course.title;
        $('.course-modal__works-title').textContent =
            course.worksTitle || '講座のイメージ';
        $('.course-modal__desc').innerHTML = course.description
            .map((p) => `<p>${paragraph(p)}</p>`)
            .join('');
        const extra = renderExtra(course);
        $('.course-modal__extra').innerHTML = extra;
        $('.course-modal__extra').hidden = !extra;
        $('.course-modal__works').innerHTML = renderWorks(course);
        // 画像がまだない講座（works が空）は、画像の見出しと枠ごと隠す
        const hasWorks = course.works.length > 0;
        $('.course-modal__works-title').hidden = !hasWorks;
        $('.course-modal__works').hidden = !hasWorks;

        try {
            const data = await loadSchedule();
            $('.course-modal__schedule').innerHTML = renderSchedule(
                course,
                data
            );
        } catch {
            $('.course-modal__schedule').innerHTML =
                '<p class="course-modal__empty">日程を読み込めませんでした。校舎・日時をご確認ください。</p>';
        }

        modal.showModal();
        $('.course-modal__box').scrollTop = 0;
        document.documentElement.classList.add('is-modal-open');
    };

    triggers.forEach((trigger) => {
        trigger.addEventListener('click', () =>
            open(trigger.dataset.course, trigger)
        );
        // カードに触れた・マウスを乗せた・フォーカスした時点で、その講座の画像を先に読み込む
        // （iPhoneのSafariは touchstart の登録がないと、押している間の :active が効かない）
        const warm = () => preloadById(trigger.dataset.course);
        trigger.addEventListener('touchstart', warm, { passive: true });
        trigger.addEventListener('pointerenter', warm);
        trigger.addEventListener('focus', warm);
    });

    $('.course-modal__close').addEventListener('click', () => modal.close());

    // 背景（dialog自体）をクリックしたら閉じる
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.close();
    });

    modal.addEventListener('close', () => {
        document.documentElement.classList.remove('is-modal-open');
        lastTrigger?.focus();
    });
}
