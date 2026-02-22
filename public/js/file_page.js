(function () {
    let panel = document.getElementById('resultPanel');
    let linkUrl = panel && panel.getAttribute('data-link-url');
    let copyBtn = document.getElementById('copyBtn');
    if (!copyBtn || !linkUrl) return;
    copyBtn.addEventListener('click', function () {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(linkUrl).then(function () {
                copyBtn.textContent = 'Copied!';
                copyBtn.classList.remove('black');
                copyBtn.classList.add('green');
                setTimeout(function () {
                    copyBtn.textContent = 'Copy link';
                    copyBtn.classList.remove('green');
                    copyBtn.classList.add('black');
                }, 2000);
            }).catch(function () { fallbackCopy(linkUrl, copyBtn); });
        } else {
            fallbackCopy(linkUrl, copyBtn);
        }
    });
    function fallbackCopy(url, btn) {
        let input = document.createElement('input');
        input.value = url;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        try {
            document.execCommand('copy');
            btn.textContent = 'Copied!';
            btn.classList.remove('black');
            btn.classList.add('green');
            setTimeout(function () {
                btn.textContent = 'Copy link';
                btn.classList.remove('green');
                btn.classList.add('black');
            }, 2000);
        } catch (e) {}
        document.body.removeChild(input);
    }

    let siteKey = window.RECAPTCHA_SITE_KEY;
    let downloadUrl = window.DOWNLOAD_URL;
    let downloadFilename = window.DOWNLOAD_FILENAME || 'download';
    let csrfToken = window.CSRF_TOKEN || '';
    let recaptchaWidgetId = null;

    window.recaptchaDownloadReady = function () {
        if (siteKey && document.getElementById('recaptchaDownloadContainer')) {
            recaptchaWidgetId = grecaptcha.render('recaptchaDownloadContainer', {
                sitekey: siteKey,
                size: 'invisible',
                callback: function (token) {
                    doDownload(token);
                }
            });
            let dlBtn = document.getElementById('downloadBtn');
            if (dlBtn) dlBtn.disabled = false;
        }
    };

    function doDownload(token) {
        if (!downloadUrl) return;
        let btn = document.getElementById('downloadBtn');
        let label = (btn && btn.getAttribute('data-label')) || ('Download ' + downloadFilename);
        if (btn) { btn.disabled = true; btn.textContent = 'Preparing...'; }
        fetch(downloadUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
            body: JSON.stringify({ recaptchaToken: token, _csrf: csrfToken })
        }).then(function (res) {
            if (!res.ok) throw new Error(res.status === 400 ? 'Verification failed' : 'Download failed');
            return res.blob();
        }).then(function (blob) {
            let url = URL.createObjectURL(blob);
            let a = document.createElement('a');
            a.href = url;
            a.download = downloadFilename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }).catch(function () {
            if (btn) { btn.disabled = false; btn.textContent = label; }
            alert('Download failed. Please try again.');
        }).then(function () {
            if (btn) { btn.disabled = false; btn.textContent = label; }
            if (recaptchaWidgetId !== null) grecaptcha.reset(recaptchaWidgetId);
        });
    }

    let downloadBtn = document.getElementById('downloadBtn');
    if (downloadBtn) {
        downloadBtn.addEventListener('click', function () {
            if (siteKey && recaptchaWidgetId !== null) {
                grecaptcha.execute(recaptchaWidgetId);
            } else if (downloadUrl) {
                window.location.href = downloadUrl;
            }
        });
    }
})();