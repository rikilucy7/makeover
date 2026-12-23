//! «вернуть родной плеер»
    // ---------- «вернуть родной» ----------
    function nativeHere() {
      if (S.adapter && S.adapter.setNativeHere) S.adapter.setNativeHere(true);
      W.location.reload();
    }
