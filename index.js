
const http = require("http");

const PORT = process.env.PORT || 10000;
const startTime = Date.now();

const server = http.createServer((req, res) => {
    res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8"
    });

    res.end(JSON.stringify({
        bot: "openbot v1.0",
        status: "online",
        kakaoConnected: false,
        uptime: Math.floor((Date.now() - startTime) / 1000)
    }, null, 2));
});

server.listen(PORT, "0.0.0.0", () => {
    console.log("openbot 서버 실행 완료");
});
