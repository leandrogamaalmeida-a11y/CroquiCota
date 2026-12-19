/* --- Web Bluetooth FNIRSI E40MPRO / IR40 --- */
      const BT_SERVICE_UUIDS = [
        '0000ee00-0000-1000-8000-00805f9b34fb',
        '0000ee01-0000-1000-8000-00805f9b34fb'
      ];
      const BT_CHAR_UUID = '0000ee02-0000-1000-8000-00805f9b34fb';
      let btDevice = null;
      let btConnected = false;
      let lastBtMeasure = '';

      function updateBtButtonUI() {
        btConnectBtn.classList.toggle('bt-connected', btConnected);
        btConnectBtn.title = btConnected
          ? 'FNIRSI conectada (toque para desconectar)'
          : 'Conectar trena Bluetooth FNIRSI';
      }

      async function toggleBluetoothIR40() {
        closeDropdowns();
        if (btConnected && btDevice && btDevice.gatt && btDevice.gatt.connected) {
          btDevice.gatt.disconnect();
          return;
        }
        if (!navigator.bluetooth) {
          showToast('Web Bluetooth indisponível neste navegador.');
          return;
        }
        try {
          // acceptAllDevices: true garante que a trena sempre apareça na lista
          const device = await navigator.bluetooth.requestDevice({
            acceptAllDevices: true,
            optionalServices: BT_SERVICE_UUIDS
          });
          btDevice = device;

          device.addEventListener('gattserverdisconnected', function () {
            btConnected = false;
            updateBtButtonUI();
            showToast('Trena FNIRSI desconectada.');
          });

          const server = await device.gatt.connect();

          // Tenta localizar automaticamente a characteristic 0000ee02 no serviço disponível
          let characteristic = null;
          for (let i = 0; i < BT_SERVICE_UUIDS.length; i += 1) {
            try {
              const service = await server.getPrimaryService(BT_SERVICE_UUIDS[i]);
              characteristic = await service.getCharacteristic(BT_CHAR_UUID);
              break;
            } catch (e) {}
          }
          if (!characteristic) {
            const services = await server.getPrimaryServices();
            for (let i = 0; i < services.length; i += 1) {
              try {
                characteristic = await services[i].getCharacteristic(BT_CHAR_UUID);
                break;
              } catch (e) {}
            }
          }
          if (!characteristic) {
            throw new Error('Characteristic 0000ee02 não encontrada na trena.');
          }

          await characteristic.startNotifications();
          characteristic.addEventListener('characteristicvaluechanged', function (event) {
            const data = event.target.value;
            // Pacote de 20 bytes começando com 0x00 0x15 -> medida em mm nos bytes 14 e 15 (Big-Endian)
            if (
              data.byteLength >= 16 &&
              data.getUint8(0) === 0x00 &&
              data.getUint8(1) === 0x15
            ) {
              const mm = data.getUint16(14, false);
              if (mm === 0) return;

              const formatted = (mm / 1000).toFixed(3).replace('.', ',') + ' m';
              lastBtMeasure = formatted;

              if (inputModal.classList.contains('open') && isMeasureInputOpen) {
                inputModalField.value = formatted;
                inputModalField.dispatchEvent(new Event('input', { bubbles: true }));
                showToast('Medida recebida: ' + formatted);
              } else {
                showToast('Trena: ' + formatted + ' (pronta para cota)');
              }
            }
          });

          btConnected = true;
          updateBtButtonUI();
          showToast('Trena FNIRSI conectada!');
        } catch (err) {
          if (err && err.name !== 'NotFoundError') {
            showToast('Erro Bluetooth: ' + (err.message || err.name));
          }
        }
      }

      btConnectBtn.addEventListener('click', toggleBluetoothIR40);
