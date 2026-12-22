// 按住中的按鍵。瀏覽器可能漏送 keyup (中文輸入法、切換視窗、右鍵選單),只靠 keyup 會讓鏡頭一直走下去,
// 所以另外看系統的「重複輸入」訊號:最後按下的鍵停止重複,就視為已經放開。
// accept(e) 傳回 false = 這次按下不算移動鍵
export function trackKeys(accept = () => true) {
  const keys = new Set(); let last = null, at = 0, repeated = false, repeats = false; // repeats = 這台電腦有重複輸入 (有人會關掉)
  const clear = () => { keys.clear(); last = null; }, drop = (c) => { keys.delete(c); if (last === c) last = null; };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return clear(); // 快捷鍵不移動
    if (!e.code || accept(e) === false) return;
    if (e.repeat) repeats = true;
    repeated = e.repeat && (last === e.code || !keys.has(e.code)); last = e.code; at = performance.now(); keys.add(e.code);
  });
  addEventListener('keyup', (e) => { if (!e.code || e.key === 'Meta' || e.key === 'Alt') return clear(); drop(e.code); if (!e.shiftKey) { drop('ShiftLeft'); drop('ShiftRight'); } });
  for (const t of ['blur', 'contextmenu', 'compositionstart']) addEventListener(t, clear);
  document.addEventListener('visibilitychange', clear);
  // 每一格呼叫:重複訊號中斷 0.6 秒 (還沒開始重複時 1.3 秒,系統的起始延遲最長約 1 秒) 就放開
  keys.check = () => { if (last && repeats && performance.now() - at > (repeated ? 600 : 1300)) drop(last); };
  return keys;
}
