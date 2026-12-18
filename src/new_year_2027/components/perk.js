/**
 * 早期入会特典
 * - 各プランの data-perk-from（掲載開始）より前、data-perk-until（期限）より後は、そのプラン（とSPのタブ）を非表示にする
 *   3月入会は3月1日 0:00 まで隠し、その瞬間から掲載する。2月入会は2月28日で自動的に消える
 * - 表示するプランがなくなったら、セクションごと非表示にする
 * - 締切が近い（COUNTDOWN_DAYS 日以内）プランには「締切まであと◯日」を出す
 * - SPはタブ（2月入会 / 3月入会）で1つずつ表示する（PCはタブを隠して全部並べる）
 *   同時に出るプランが1件のときはタブを出さない
 * - SPは各プランの「新規入会者向けイベントの詳細」ボタンで、イベントの説明をモーダル表示する
 *   （PCは説明をページ内に表示し、ボタンは隠す。モーダルの中身はページ内の説明を写す）
 */
const DAY = 24 * 60 * 60 * 1000;
const COUNTDOWN_DAYS = 31;

function applyDeadlines(section) {
    const now = Date.now();
    const plans = section.querySelectorAll('[data-perk-until]');
    let visible = 0;
    plans.forEach((plan) => {
        const until = Date.parse(plan.dataset.perkUntil);
        const from = plan.dataset.perkFrom
            ? Date.parse(plan.dataset.perkFrom)
            : NaN;
        const tab = section.querySelector(
            `[data-perk-tab="${plan.dataset.perkPanel}"]`
        );
        // 掲載開始前・期限後は隠す。日付が読めないプランはそのまま出す
        const beforeStart = !Number.isNaN(from) && now < from;
        const afterEnd = !Number.isNaN(until) && now > until;
        if (beforeStart || afterEnd) {
            plan.hidden = true;
            if (tab) tab.hidden = true;
            return;
        }
        plan.hidden = false;
        if (tab) tab.hidden = false;
        visible += 1;
        if (Number.isNaN(until)) return;

        const countdown = plan.querySelector('[data-perk-countdown]');
        if (!countdown) return;
        // 締切日の23:59:59 を期限にしているので、切り捨てで「当日 = 0日」になる
        const days = Math.floor((until - now) / DAY);
        if (days > COUNTDOWN_DAYS) return;
        countdown.innerHTML =
            days === 0
                ? '<strong class="perk__countdown-num">本日</strong>締切！'
                : `締切まであと<strong class="perk__countdown-num">${days}</strong>日`;
        countdown.hidden = false;
    });
    return !plans.length || visible > 0;
}

function initTabs(section) {
    const tabList = section.querySelector('.perk__tabs');
    if (!tabList) return;
    const tabs = () =>
        [...tabList.querySelectorAll('[data-perk-tab]')].filter(
            (t) => !t.hidden
        );
    const panels = section.querySelectorAll('[data-perk-panel]');

    const activate = (key, focus = false) => {
        tabs().forEach((tab) => {
            const on = tab.dataset.perkTab === key;
            tab.setAttribute('aria-selected', String(on));
            tab.tabIndex = on ? 0 : -1;
            if (on && focus) tab.focus();
        });
        panels.forEach((panel) => {
            panel.classList.toggle(
                'is-active',
                panel.dataset.perkPanel === key
            );
        });
    };

    tabList.addEventListener('click', (e) => {
        const tab = e.target.closest('[data-perk-tab]');
        if (tab) activate(tab.dataset.perkTab);
    });
    tabList.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const list = tabs();
        const i = list.findIndex(
            (t) => t.getAttribute('aria-selected') === 'true'
        );
        const next =
            list[
                (i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) %
                    list.length
            ];
        if (next) {
            e.preventDefault();
            activate(next.dataset.perkTab, true);
        }
    });

    // 掲載期間外で消えたタブを除いた、最初のタブを開いておく
    // 1件だけの期間（2月だけ、または3月だけ）はタブを出さない
    const list = tabs();
    if (list.length < 2) tabList.hidden = true;
    const first = list[0];
    if (first) activate(first.dataset.perkTab);
    if (list.length >= 2) section.classList.add('has-tabs');
}

function initEventModal(section, modalSelector) {
    const modal = document.querySelector(modalSelector);
    const source = section.querySelector('.perk__event');
    if (!modal || !source || typeof modal.showModal !== 'function') return;

    const box = modal.querySelector('.perk-modal__box');
    const body = modal.querySelector('.perk-modal__body');
    // ページ内の説明を写す（見出しにモーダルのタイトル用の id を付ける）
    body.innerHTML = source.innerHTML;
    const title = body.querySelector('.perk__event-title');
    if (title) title.id = 'perk-modal-title';

    let lastTrigger = null;
    section.addEventListener('click', (e) => {
        const button = e.target.closest('[data-perk-event-open]');
        if (!button) return;
        lastTrigger = button;
        modal.showModal();
        box.scrollTop = 0;
        document.documentElement.classList.add('is-modal-open');
    });

    modal
        .querySelector('.perk-modal__close')
        .addEventListener('click', () => modal.close());
    // 背景（dialog自体）をクリックしたら閉じる
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.close();
    });
    modal.addEventListener('close', () => {
        document.documentElement.classList.remove('is-modal-open');
        if (lastTrigger) lastTrigger.focus({ preventScroll: true });
    });
}

export default function initPerk(
    selector = '#perk',
    modalSelector = '#perk-modal'
) {
    const section = document.querySelector(selector);
    if (!section) return;
    if (!applyDeadlines(section)) {
        section.hidden = true;
        return;
    }
    initTabs(section);
    initEventModal(section, modalSelector);
}
