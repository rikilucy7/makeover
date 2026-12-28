//! Worker из текста (плеер живёт в мире страницы, отдельного файла у него нет)
    // ---------- Worker из blob ----------
    // end() останавливает Worker и освобождает адрес
    function blobWorker(code) {
      const url = W.URL.createObjectURL(new W.Blob([code], { type: 'text/javascript' })), worker = new W.Worker(url);
      return { worker, end() { worker.terminate(); W.URL.revokeObjectURL(url); } };
    }
