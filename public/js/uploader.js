$(document).ready(function () {
    const submitButton = $('#submitButton');
    const statusMessage = $("#statusMessage");
    const progressBar = $("#progressBar");
    const progressContainer = $(".progress");
    const csrfToken = $("input[name='_csrf']").val();
    const siteKey = window.RECAPTCHA_SITE_KEY;
    let recaptchaWidgetId = null;

    window.recaptchaUploadReady = function () {
        if (siteKey && document.getElementById("recaptchaContainer")) {
            recaptchaWidgetId = grecaptcha.render("recaptchaContainer", {
                sitekey: siteKey,
                size: "invisible",
                callback: function (token) {
                    doUpload(token);
                }
            });
            submitButton.prop("disabled", false);
        }
    };

    function doUpload(recaptchaToken) {
        const form = $("#uploadForm")[0];
        const formData = new FormData(form);
        formData.append("_csrf", csrfToken);
        if (recaptchaToken) formData.append("recaptchaToken", recaptchaToken);

        submitButton.prop("disabled", true).text("Uploading...");
        progressContainer.show();
        progressBar.css("width", "0%");
        statusMessage.text("").removeClass("red-text green-text");

        const xhr = new XMLHttpRequest();

        xhr.upload.addEventListener("progress", function (ev) {
            if (ev.lengthComputable) {
                const pct = Math.round((ev.loaded / ev.total) * 100);
                progressBar.css("width", pct + "%");
            }
        });

        xhr.addEventListener("load", function () {
            progressBar.css("width", "100%");
            if (recaptchaWidgetId !== null) grecaptcha.reset(recaptchaWidgetId);
            let data;
            try {
                data = JSON.parse(xhr.responseText);
            } catch (err) {
                statusMessage.addClass("red-text").text("Invalid response from server.");
                submitButton.prop("disabled", false).text("upload file");
                return;
            }
            if (data.success && data.id) {
                window.location.href = "/a/" + data.id;
            } else if (data.success) {
                statusMessage.addClass("green-text").text("Upload complete.");
                submitButton.prop("disabled", false).text("upload file");
                form.reset();
            } else {
                statusMessage.addClass("red-text").text(data.error || "Upload failed.");
                submitButton.prop("disabled", false).text("upload file");
            }
        });

        xhr.addEventListener("error", function () {
            if (recaptchaWidgetId !== null) grecaptcha.reset(recaptchaWidgetId);
            statusMessage.addClass("red-text").text("Network error. Please try again.");
            submitButton.prop("disabled", false).text("upload file");
        });

        xhr.addEventListener("abort", function () {
            if (recaptchaWidgetId !== null) grecaptcha.reset(recaptchaWidgetId);
            statusMessage.addClass("red-text").text("Upload cancelled.");
            submitButton.prop("disabled", false).text("upload file");
        });

        xhr.open("POST", "/upload");
        xhr.setRequestHeader("X-CSRF-Token", csrfToken);
        xhr.send(formData);
    }

    $("#uploadForm").submit(function (e) {
        e.preventDefault();
        if (siteKey && recaptchaWidgetId !== null) {
            grecaptcha.execute(recaptchaWidgetId);
        } else {
            doUpload(null);
        }
    });
});