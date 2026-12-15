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
} from '../tools/schedule_data.js?v=20261215073755';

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
        course?.works.forEach(({ src }) => {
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
        $('.course-modal__subtitle').textContent =
            course.worksTitle || '講座のイメージ';
        $('.course-modal__desc').innerHTML = course.description
            .map((p) => `<p>${escapeHtml(p)}</p>`)
            .join('');
        $('.course-modal__works').innerHTML = renderWorks(course);
        // 画像がまだない講座（works が空）は、画像の見出しと枠ごと隠す
        const hasWorks = course.works.length > 0;
        $('.course-modal__subtitle').hidden = !hasWorks;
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
