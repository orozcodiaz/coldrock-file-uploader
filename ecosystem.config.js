// PM2 config file
module.exports = {
    apps : [{
        name      : 'Cold Rock Uploader',
        script    : 'index.js',
        watch     : true,
        ignore_watch : [
            'uploads',
            '*.lock',
            '.git',
            'db/uploader.db',
            'db/uploader.db-journal'
        ],
        watch_options: {
            followSymlinks: false
        }
    }]
};
