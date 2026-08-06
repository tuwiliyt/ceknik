document.addEventListener('DOMContentLoaded', () => {
    const nikInput = document.getElementById('nikInput');
    const extractBtn = document.getElementById('extractBtn');
    const errorMsg = document.getElementById('errorMsg');
    const resultCard = document.getElementById('resultCard');
    const resultContent = document.getElementById('resultContent');
    const loader = document.getElementById('loader');

    // Restrict input to numbers only
    nikInput.addEventListener('input', function(e) {
        this.value = this.value.replace(/[^0-9]/g, '');
        errorMsg.classList.remove('show');
    });

    extractBtn.addEventListener('click', processNIK);
    nikInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') processNIK();
    });

    async function processNIK() {
        const nik = nikInput.value.trim();
        
        // Basic validation
        if (nik.length !== 16) {
            showError('NIK harus terdiri tepat 16 digit angka.');
            return;
        }

        // Hide errors and show loader
        showError('');
        resultCard.classList.remove('hidden');
        resultContent.classList.add('hidden');
        loader.classList.remove('hidden');
        
        // Parse Local Data
        const parsedData = parseNIKOffline(nik);
        if (!parsedData.isValid) {
            loader.classList.add('hidden');
            resultCard.classList.add('hidden');
            showError(parsedData.errorMessage);
            return;
        }

        try {
            // Fetch precise region names from Emsifa API
            const regionData = await fetchRegionData(
                parsedData.kodeProvinsi,
                parsedData.kodeKabKota,
                parsedData.kodeKecamatan
            );

            // Populate UI
            document.getElementById('resProvinsi').textContent = regionData.provinsi || parsedData.kodeProvinsi;
            document.getElementById('resKota').textContent = regionData.kabkota || parsedData.kodeKabKota;
            document.getElementById('resKecamatan').textContent = regionData.kecamatan || parsedData.kodeKecamatan;
            
            document.getElementById('resGender').textContent = parsedData.jenisKelamin;
            
            // Format Date (e.g., 21 Oktober 1981)
            const dateObj = new Date(parsedData.tanggalLahir);
            const formattedDate = dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
            document.getElementById('resTglLahir').textContent = formattedDate;
            
            document.getElementById('resUsia').textContent = `${parsedData.usiaTahun} Tahun`;
            document.getElementById('resUrut').textContent = parsedData.nomorUrut;

            const statusBadge = document.getElementById('resStatus');
            if (parsedData.isEligibleKTP) {
                statusBadge.textContent = "Wajib KTP";
                statusBadge.className = "value badge eligible";
            } else {
                statusBadge.textContent = "Belum Wajib KTP";
                statusBadge.className = "value badge not-eligible";
            }

            // Show result
            loader.classList.add('hidden');
            resultContent.classList.remove('hidden');

        } catch (error) {
            loader.classList.add('hidden');
            resultCard.classList.add('hidden');
            showError('Gagal mengambil data wilayah. Pastikan internet Anda aktif.');
        }
    }

    function parseNIKOffline(nik) {
        const kodeProvinsi = nik.substring(0, 2);
        const kodeKabKota = nik.substring(0, 4);
        const kodeKecamatan = nik.substring(0, 6);

        let rawDay = parseInt(nik.substring(6, 8), 10);
        const rawMonth = parseInt(nik.substring(8, 10), 10);
        const rawYear = parseInt(nik.substring(10, 12), 10);
        const nomorUrut = nik.substring(12, 16);

        let jenisKelamin = 'PRIA';
        if (rawDay > 40) {
            jenisKelamin = 'WANITA';
            rawDay = rawDay - 40;
        }

        const currentYear = new Date().getFullYear();
        const currentShortYear = currentYear % 100;
        const fullYear = (rawYear > currentShortYear) ? 1900 + rawYear : 2000 + rawYear;

        const birthDate = new Date(fullYear, rawMonth - 1, rawDay);
        if (
            birthDate.getFullYear() !== fullYear ||
            birthDate.getMonth() !== rawMonth - 1 ||
            birthDate.getDate() !== rawDay
        ) {
            return { isValid: false, errorMessage: "Tanggal lahir pada NIK tidak valid secara kalender." };
        }

        const today = new Date();
        let usia = today.getFullYear() - birthDate.getFullYear();
        const m = today.getMonth() - birthDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
            usia--;
        }

        const isoBirthDate = `${fullYear}-${String(rawMonth).padStart(2, '0')}-${String(rawDay).padStart(2, '0')}`;

        return {
            isValid: true,
            kodeProvinsi,
            kodeKabKota,
            kodeKecamatan,
            jenisKelamin,
            tanggalLahir: isoBirthDate,
            usiaTahun: usia,
            isEligibleKTP: usia >= 17,
            nomorUrut
        };
    }

    async function fetchRegionData(provId, kabId, kecId) {
        const baseUrl = 'https://emsifa.github.io/api-wilayah-indonesia/api';
        let resProv = '', resKab = '', resKec = '';

        try {
            // Fetch Province
            const provRes = await fetch(`${baseUrl}/provinces.json`);
            if (!provRes.ok) throw new Error('API error');
            const provinces = await provRes.json();
            const province = provinces.find(p => p.id === provId);
            resProv = province ? toTitleCase(province.name) : `Provinsi (${provId})`;

            // Fetch Regency
            const kabRes = await fetch(`${baseUrl}/regencies/${provId}.json`);
            if (kabRes.ok) {
                const regencies = await kabRes.json();
                const regency = regencies.find(r => r.id === kabId);
                resKab = regency ? toTitleCase(regency.name) : `Kab/Kota (${kabId})`;
            }

            // Fetch District
            const kecRes = await fetch(`${baseUrl}/districts/${kabId}.json`);
            if (kecRes.ok) {
                const districts = await kecRes.json();
                const district = districts.find(d => d.id === kecId);
                resKec = district ? toTitleCase(district.name) : `Kecamatan (${kecId})`;
            }

        } catch (e) {
            console.error("API Wilayah Error:", e);
        }

        return {
            provinsi: resProv,
            kabkota: resKab,
            kecamatan: resKec
        };
    }

    function toTitleCase(str) {
        return str.toLowerCase().replace(/\b\w/g, s => s.toUpperCase());
    }

    function showError(msg) {
        if (msg) {
            errorMsg.textContent = msg;
            errorMsg.classList.add('show');
        } else {
            errorMsg.classList.remove('show');
            setTimeout(() => { errorMsg.textContent = ''; }, 200);
        }
    }
});
