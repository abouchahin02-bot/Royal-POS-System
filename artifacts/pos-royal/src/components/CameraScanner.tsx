  const toggleTorch = async () => {
    const next = !torchEnabled;

    if (isNative) {
      // 1) محاولة عبر ML Kit BarcodeScanner إن كانت مدعومة
      try {
        const mlkitTorch = BarcodeScanner as unknown as {
          toggleTorch?: () => Promise<void>;
          setTorchMode?: (opts: { mode: "on" | "off" }) => Promise<void>;
        };
        if (typeof mlkitTorch.toggleTorch === "function") {
          await mlkitTorch.toggleTorch();
          setTorchEnabled(next);
          setTorchAvailable(true);
          return;
        }
      } catch {
        // نكمل إلى Torch plugin
      }

      // 2) محاولة عبر @capawesome/capacitor-torch
      try {
        if (next) await Torch.enable();
        else await Torch.disable();
        setTorchEnabled(next);
        setTorchAvailable(true);
        return;
      } catch {
        // نكمل إلى الجسر الأصلي في MainActivity
      }

      // 3) Fallback مباشر عبر CameraManager في AndroidPrint
      try {
        const bridge = (
          window as unknown as {
            AndroidPrint?: { setTorch?: (enabled: boolean) => string };
          }
        ).AndroidPrint;
        if (bridge?.setTorch) {
          const res = bridge.setTorch(next);
          if (res === "ok") {
            setTorchEnabled(next);
            setTorchAvailable(true);
            return;
          }
        }
      } catch {
        // ignore
      }

      showStatus("لا يدعم هذا الجهاز تشغيل الفلاش.");
      return;
    }

    const scanner = scannerRef.current;
    if (!scanner || !scanning) {
      showStatus("الفلاش غير متاح في هذه الكاميرا.");
      return;
    }

    const video = document.querySelector<HTMLVideoElement>(`#${SCANNER_ID} video`);
    const track = (video?.srcObject as MediaStream | null)?.getVideoTracks()[0];
    if (track) {
      try {
        await track.applyConstraints({
          advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
        });
        setTorchEnabled(next);
        setTorchAvailable(true);
        return;
      } catch {
        // ignore
      }
    }

    try {
      await scanner.applyVideoConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchEnabled(next);
    } catch {
      setTorchAvailable(false);
      setTorchEnabled(false);
      showStatus("لا يدعم هذا الجهاز تشغيل الفلاش.");
    }
  };
