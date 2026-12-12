/**
 * 早期入会特典
 * - 各プランの data-perk-until（期限の日時）を過ぎたら、そのプラン（とSPのタブ）を非表示にする
 * - 表示するプランがなくなったら、セクションごと非表示にする
 * - 締切が近い（COUNTDOWN_DAYS 日以内）プランには「締切まであと◯日」を出す
 * - SPはタブ（2月入会 / 3月入会 / イベント内容）で1つずつ表示する（PCはタブを隠して全部並べる）
 */
const DAY = 24 * 60 * 60 * 1000;
const COUNTDOWN_DAYS = 31;

function applyDeadlines(section) {
    const now = Date.now();
    const plans = section.querySelectorAll('[data-perk-until]');
    let visible = 0;
    plans.forEach((plan) => {
        const until = Date.parse(plan.dataset.perkUntil);
        if (Number.isNaN(until)) {
            visible += 1;
            return;
        }
        if (now > until) {
            plan.hidden = true;
            const tab = section.querySelector(
                `[data-perk-tab="${plan.dataset.perkPanel}"]`
            );
            if (tab) tab.hidden = true;
            return;
        }
        visible += 1;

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

    // 期限切れで消えたタブを除いた、最初のタブを開いておく
    const first = tabs()[0];
    if (first) activate(first.dataset.perkTab);
    section.classList.add('has-tabs');
}

export default function initPerk(selector = '#perk') {
    const section = document.querySelector(selector);
    if (!section) return;
    if (!applyDeadlines(section)) {
        section.hidden = true;
        return;
    }
    initTabs(section);
}
