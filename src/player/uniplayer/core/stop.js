//! остановка и уборка за собой
    function stop() {
      omDrop();
      S.destroyed = true;
      try { netSave(); } catch (e) { /* уборка не зависит от записи памяти */ }
      uiStop();
      if (AQ.ro && AQ.ro.disconnect) { AQ.ro.disconnect(); AQ.ro = null; }
      retryLater(null);
      awUnbind();
      msGuard(false);
      if (MS.timer) { clearTimeout(MS.timer); MS.timer = 0; }
      if (S.adapter && S.adapter.pageHead) S.adapter.pageHead(false);
      if (TL.timer) { clearInterval(TL.timer); TL.timer = 0; }
      if (JR.timer) { clearInterval(JR.timer); JR.timer = 0; JR.live++; }
      if (PH.timer) { clearInterval(PH.timer); PH.timer = 0; }
      if (S.onWheel) W.removeEventListener('wheel', S.onWheel, true);
      if (PH.move) { D.removeEventListener('pointermove', PH.move, true); PH.move = null; }
      if (PH.down) { D.removeEventListener('pointerdown', PH.down, true); PH.down = null; }
      try { S.art && S.art.destroy(true); } catch (e) { /* ignore */ }
      if (S.engine) S.engine.destroy();
      if (S.host) S.host.remove();
      if (S.parentEl) { S.parentEl.removeAttribute('data-up-box'); if (S.parentStyle == null) S.parentEl.removeAttribute('style'); else S.parentEl.setAttribute('style', S.parentStyle); }
      for (const n of D.querySelectorAll('[data-up-hidden]')) { n.style.removeProperty('display'); n.removeAttribute('data-up-hidden'); }
      api.claimed = false; api.ready = false;
      api.emit('destroy', {});
    }
