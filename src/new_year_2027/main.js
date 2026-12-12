import CustomLinkHandler from '../common/custom_link.js?v=20261212052742';
import initApplyFormLinks from './components/apply_form.js?v=20261212052742';
import initApplyBar from './components/apply_bar.js?v=20261212052742';
import initLineFollow from './components/line_follow.js?v=20261212052742';
import initFvCatch from './components/fv_catch.js?v=20261212052742';
import initSchedule from './components/schedule.js?v=20261212052742';
import initCourseModal from './components/course_modal.js?v=20261212052742';
import initVoiceModal from './components/voice_modal.js?v=20261212052742';
import initPerk from './components/perk.js?v=20261212052742';
import initMarquee from './tools/marquee.js?v=20261212052742';
import initLoopSlider from './tools/loop_slider.js?v=20261212052742';

document.addEventListener('DOMContentLoaded', async () => {
    // ファーストビュー（キャッチコピーの演出）
    initFvCatch();
    // 追従LINEボタン
    initLineFollow();
    // SPの画面下の固定申込帯（最下部の申込CTAへスクロール）
    initApplyBar();
    // 無限スライド（授業風景）
    initMarquee();
    // 途切れずに流れるスライド（メッセージ。指でも動かせる）
    initLoopSlider();
    // 講座詳細モーダル
    initCourseModal();
    // メッセージの全文モーダル
    initVoiceModal();
    // 早期入会特典（期限を過ぎたプランを隠す）
    initPerk();
    // メール申込フォームへのリンク
    initApplyFormLinks();
    // 校舎・日時（JSONから描画）
    await initSchedule();
    // カスタムリンクの実行（フッターの規約類）
    new CustomLinkHandler().applyLinks();
});
