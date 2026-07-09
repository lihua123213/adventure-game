import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 勇者之路 联机服务器
 * 纯 Java 实现，零外部依赖。编译: javac GameServer.java  运行: java GameServer
 */
public class GameServer {
    private static final int PORT = 9000;
    private static final int TICK_RATE = 20; // 每秒同步次数

    private ServerSocket serverSocket;
    private final ConcurrentMap<String, GameRoom> rooms = new ConcurrentHashMap<>();
    private final ScheduledExecutorService scheduler = Executors.newScheduledThreadPool(2);
    private final AtomicInteger roomIdGen = new AtomicInteger(1);

    public static void main(String[] args) {
        new GameServer().start();
    }

    public void start() {
        try {
            serverSocket = new ServerSocket(PORT);
            System.out.println("[服务器] 启动成功，端口 " + PORT);
            System.out.println("[服务器] 本机IP列表:");
            listLocalIps();

            scheduler.scheduleAtFixedRate(this::broadcastLoop, 0, 1000 / TICK_RATE, TimeUnit.MILLISECONDS);

            while (true) {
                Socket client = serverSocket.accept();
                System.out.println("[连接] 新客户端: " + client.getInetAddress());
                new Thread(() -> handleClient(client)).start();
            }
        } catch (IOException e) {
            System.err.println("[错误] 服务器异常: " + e.getMessage());
        }
    }

    private void listLocalIps() {
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces.hasMoreElements()) {
                NetworkInterface iface = ifaces.nextElement();
                if (iface.isLoopback() || !iface.isUp()) continue;
                Enumeration<InetAddress> addrs = iface.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (addr instanceof java.net.Inet4Address) {
                        System.out.println("  -> " + addr.getHostAddress());
                    }
                }
            }
        } catch (Exception e) {
            System.out.println("  (无法枚举)");
        }
    }

    // --- 客户端连接处理 ---
    private void handleClient(Socket socket) {
        try {
            WebSocket ws = new WebSocket(socket);
            ws.doHandshake();

            // 等待客户端发送 join 消息
            String initMsg = ws.readText();
            if (initMsg == null) { socket.close(); return; }

            @SuppressWarnings("unchecked")
            Map<String, Object> msg = (Map<String, Object>) parseJson(initMsg);
            String type = (String) msg.get("type");

            if (!"join".equals(type)) { socket.close(); return; }

            String playerName = (String) msg.get("name");
            String mode = (String) msg.getOrDefault("mode", "single");
            String roomId = (String) msg.get("room");

            GameRoom room;
            if ("create".equals(mode)) {
                int code = roomIdGen.getAndIncrement();
                room = new GameRoom(String.valueOf(code));
                rooms.put(room.id, room);
                System.out.println("[房间] 创建: " + room.id);
            } else if ("join".equals(mode) && (roomId == null || roomId.isEmpty())) {
                // Auto-join: find first available room with space
                room = null;
                for (GameRoom r : rooms.values()) {
                    if (r.players.size() < 2 && !r.running) {
                        room = r;
                        break;
                    }
                }
                if (room == null) {
                    ws.sendText("{\"type\":\"error\",\"msg\":\"无可用房间\"}");
                    socket.close();
                    return;
                }
                System.out.println("[房间] " + playerName + " 自动加入: " + room.id);
            } else if ("join".equals(mode) && roomId != null && !roomId.isEmpty()) {
                room = rooms.get(roomId);
                if (room == null || room.players.size() >= 2) {
                    ws.sendText("{\"type\":\"error\",\"msg\":\"房间不存在或已满\"}");
                    socket.close();
                    return;
                }
                System.out.println("[房间] " + playerName + " 加入: " + room.id);
            } else {
                // 单人模式: 独享房间
                room = new GameRoom("solo_" + roomIdGen.getAndIncrement());
                rooms.put(room.id, room);
            }

            String playerId = "p_" + UUID.randomUUID().toString().substring(0, 6);
            PlayerConn pc = new PlayerConn(playerId, playerName, ws);
            room.addPlayer(pc);

            // 发送加入确认
            ws.sendText(json(
                "type", "joined",
                "playerId", playerId,
                "roomId", room.id,
                "playerIndex", room.players.indexOf(pc)
            ));

            // 广播其他玩家加入
            if (room.players.size() == 2) {
                room.broadcast(json("type", "gameStart", "level", room.level), null);
                room.running = true;
                System.out.println("[房间] " + room.id + " 双人游戏开始");
            }

            // 消息循环
            while (!socket.isClosed()) {
                String raw = ws.readText();
                if (raw == null) break;
                // worldState 体积大，用快速字符串检测避免完整解析
                if (raw.startsWith("{\"type\":\"worldState\"")) {
                    room.worldData = raw;
                    continue;
                }
                @SuppressWarnings("unchecked")
                Map<String, Object> m = (Map<String, Object>) parseJson(raw);
                if ("input".equals(m.get("type"))) {
                    pc.updateInput(m);
                } else if ("setLevel".equals(m.get("type"))) {
                    Object lv = m.get("level");
                    if (lv instanceof Double) {
                        room.level = ((Double) lv).intValue();
                        System.out.println("[房间] " + room.id + " 设置关卡: " + room.level);
                    }
                }
            }

            room.removePlayer(pc);
            if (room.players.isEmpty()) {
                rooms.remove(room.id);
                System.out.println("[房间] 销毁: " + room.id);
            }
            socket.close();
        } catch (Exception e) {
            System.err.println("[客户端错误] " + e.getMessage());
        }
    }

    // --- 广播循环 (20Hz) ---
    private void broadcastLoop() {
        for (GameRoom room : rooms.values()) {
            if (!room.running) continue;
            room.tick();
            String state = room.buildState();
            room.broadcast(state, null);
        }
    }

    // ==================== WebSocket 协议实现 ====================
    static class WebSocket {
        private final Socket socket;
        private final InputStream in;
        private final OutputStream out;

        WebSocket(Socket s) throws IOException {
            this.socket = s;
            this.in = s.getInputStream();
            this.out = s.getOutputStream();
        }

        void doHandshake() throws IOException {
            BufferedReader reader = new BufferedReader(new InputStreamReader(in));
            String key = "";
            String line;
            while ((line = reader.readLine()) != null && !line.isEmpty()) {
                if (line.startsWith("Sec-WebSocket-Key:")) {
                    key = line.split(": ")[1].trim();
                }
            }
            String accept = sha1Base64(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11");
            String resp = "HTTP/1.1 101 Switching Protocols\r\n" +
                "Upgrade: websocket\r\n" +
                "Connection: Upgrade\r\n" +
                "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
            out.write(resp.getBytes());
            out.flush();
        }

        String readText() throws IOException {
            int b = in.read();
            if (b == -1) return null;
            boolean masked = ((b >> 7) & 1) == 1;
            int opcode = b & 0x0F;
            if (opcode == 0x08) return null; // close
            if (opcode == 0x09) { sendPong(); return readText(); } // ping

            int len = in.read() & 0xFF;
            boolean hasMask = (len & 0x80) != 0;
            len = len & 0x7F;
            if (len == 126) { len = (in.read() << 8) | in.read(); }
            else if (len == 127) {
                len = 0;
                for (int i = 0; i < 8; i++) len = (len << 8) | in.read();
            }
            byte[] maskKey = hasMask ? new byte[4] : null;
            if (hasMask) { in.read(maskKey); }
            byte[] data = new byte[len];
            int read = 0;
            while (read < len) { read += in.read(data, read, len - read); }
            if (hasMask) {
                for (int i = 0; i < len; i++) data[i] ^= maskKey[i % 4];
            }
            return new String(data, "UTF-8");
        }

        void sendText(String msg) throws IOException {
            byte[] data = msg.getBytes("UTF-8");
            synchronized (out) {
                out.write(0x81); // FIN + text opcode
                if (data.length < 126) {
                    out.write(data.length);
                } else if (data.length <= 65535) {
                    out.write(126);
                    out.write((data.length >> 8) & 0xFF);
                    out.write(data.length & 0xFF);
                } else {
                    out.write(127);
                    for (int i = 7; i >= 0; i--) out.write((data.length >> (i * 8)) & 0xFF);
                }
                out.write(data);
                out.flush();
            }
        }

        private void sendPong() throws IOException {
            synchronized (out) {
                out.write(new byte[]{(byte) 0x8A, 0x00});
                out.flush();
            }
        }

        private static String sha1Base64(String input) {
            try {
                MessageDigest md = MessageDigest.getInstance("SHA-1");
                byte[] hash = md.digest(input.getBytes());
                return Base64.getEncoder().encodeToString(hash);
            } catch (NoSuchAlgorithmException e) {
                return "";
            }
        }

        void close() throws IOException { socket.close(); }
    }

    // ==================== 游戏房间 ====================
    static class GameRoom {
        final String id;
        final List<PlayerConn> players = new CopyOnWriteArrayList<>();
        volatile boolean running = false;
        int level = 1; // 房主选择的关卡

        // 游戏世界状态
        final List<EnemyState> enemies = new ArrayList<>();
        final List<ProjectileState> projectiles = new ArrayList<>();
        int totalKills = 0;
        boolean bossSpawned = false;
        boolean bossDefeated = false;
        double bossHP = 500, bossMaxHP = 500;
        boolean exitActive = false;
        volatile String worldData = null;

        GameRoom(String id) { this.id = id; }

        synchronized void addPlayer(PlayerConn pc) {
            if (players.size() < 2) {
                players.add(pc);
                pc.room = this;
            }
        }

        synchronized void removePlayer(PlayerConn pc) {
            players.remove(pc);
            if (players.isEmpty()) running = false;
            if (players.size() == 1) {
                broadcast(json("type", "playerLeft", "playerId", pc.id), pc);
            }
        }

        void broadcast(String msg, PlayerConn exclude) {
            for (PlayerConn pc : players) {
                if (pc == exclude) continue;
                try { pc.ws.sendText(msg); } catch (IOException e) { /* ignore */ }
            }
        }

        // 服务器端游戏逻辑 (20Hz) — 敌人由房主权威管理，服务器只做玩家移动中继
        void tick() {
            // 从玩家输入更新位置 (简化物理)
            for (PlayerConn pc : players) {
                double speed = 2.0;
                pc.x += pc.vx * speed;
                pc.y += pc.vy;
                if (pc.y < 460) pc.vy += 0.6;
                else { pc.y = 460; pc.vy = 0; pc.grounded = true; }
                if (pc.x < 0) pc.x = 0;
                if (pc.x > 3940) pc.x = 3940;
                pc.animTime += 0.16;
            }
        }

        String buildState() {
            StringBuilder sb = new StringBuilder("{\"type\":\"state\",\"players\":[");
            for (int i = 0; i < players.size(); i++) {
                PlayerConn p = players.get(i);
                if (i > 0) sb.append(",");
                sb.append(p.toStateJson());
            }
            sb.append("],\"enemies\":[");
            for (int i = 0; i < enemies.size(); i++) {
                if (i > 0) sb.append(",");
                sb.append(enemies.get(i).toJson());
            }
            sb.append("],\"kills\":").append(totalKills);
            sb.append(",\"bossSpawned\":").append(bossSpawned);
            sb.append(",\"bossDefeated\":").append(bossDefeated);
            sb.append(",\"exitActive\":").append(exitActive);
            sb.append(",\"bossHP\":").append(bossHP);
            sb.append(",\"bossMaxHP\":").append(bossMaxHP);
            if (worldData != null) {
                sb.append(",\"world\":").append(worldData);
                worldData = null; // 已发送，清空等待下次更新
            }
            sb.append("}");
            return sb.toString();
        }
    }

    // ==================== 玩家连接 ====================
    static class PlayerConn {
        final String id, name;
        final WebSocket ws;
        GameRoom room;
        double x = 100, y = 380, vx = 0, vy = 0;
        boolean grounded = false, facingRight = true, attacking = false;
        int hp = 100, maxHp = 100, level = 1, xp = 0, xpToNext = 30;
        double animTime = 0;

        PlayerConn(String id, String name, WebSocket ws) {
            this.id = id; this.name = name; this.ws = ws;
        }

        @SuppressWarnings("unchecked")
        void updateInput(Map<String, Object> msg) {
            Map<String, Object> keys = (Map<String, Object>) msg.get("keys");
            if (keys == null) return;
            vx = 0;
            if (toBool(keys.get("left"))) { vx = -1; facingRight = false; }
            if (toBool(keys.get("right"))) { vx = 1; facingRight = true; }
            if (toBool(keys.get("jump")) && grounded) { vy = -15; grounded = false; }
            attacking = toBool(keys.get("attack"));
        }

        private boolean toBool(Object o) {
            return o instanceof Boolean && (Boolean) o;
        }

        String toStateJson() {
            return "{\"id\":\"" + id + "\",\"name\":\"" + name +
                "\",\"x\":" + x + ",\"y\":" + y + ",\"vx\":" + vx + ",\"vy\":" + vy +
                ",\"hp\":" + hp + ",\"maxHp\":" + maxHp + ",\"level\":" + level +
                ",\"xp\":" + xp + ",\"xpToNext\":" + xpToNext +
                ",\"facingRight\":" + facingRight + ",\"attacking\":" + attacking +
                ",\"grounded\":" + grounded + ",\"animTime\":" + animTime + "}";
        }
    }

    // ==================== 敌人状态 ====================
    static class EnemyState {
        String id, type;
        double x, y, vx, vy;
        int hp = 30, maxHp = 30;
        boolean facingRight = true;

        String toJson() {
            return "{\"id\":\"" + id + "\",\"type\":\"" + type +
                "\",\"x\":" + x + ",\"y\":" + y + ",\"hp\":" + hp +
                ",\"maxHp\":" + maxHp + ",\"facingRight\":" + facingRight + "}";
        }
    }

    static class ProjectileState {
        String id; double x, y, vx, vy; int damage; String owner;
    }

    // ==================== 工具方法 ====================
    @SuppressWarnings("unchecked")
    static Object parseJson(String json) {
        // 极简 JSON 解析器 (仅支持本游戏需要的格式)
        Map<String, Object> map = new LinkedHashMap<>();
        json = json.trim();
        if (!json.startsWith("{")) return map;
        json = json.substring(1, json.length() - 1);
        String[] pairs = smartSplit(json);
        for (String pair : pairs) {
            int colon = pair.indexOf(':');
            if (colon < 0) continue;
            String key = pair.substring(0, colon).trim();
            if (key.startsWith("\"") && key.endsWith("\"")) key = key.substring(1, key.length() - 1);
            String val = pair.substring(colon + 1).trim();
            if (val.startsWith("\"")) {
                map.put(key, val.substring(1, val.length() - 1));
            } else if ("true".equals(val)) {
                map.put(key, true);
            } else if ("false".equals(val)) {
                map.put(key, false);
            } else if (val.startsWith("{")) {
                map.put(key, parseJson(val));
            } else if (val.startsWith("[")) {
                map.put(key, parseJsonArray(val));
            } else {
                try { map.put(key, Double.parseDouble(val)); } catch (Exception e) { map.put(key, val); }
            }
        }
        return map;
    }

    static List<Object> parseJsonArray(String json) {
        List<Object> list = new ArrayList<>();
        json = json.trim();
        if (!json.startsWith("[") || !json.endsWith("]")) return list;
        json = json.substring(1, json.length() - 1).trim();
        if (json.isEmpty()) return list;
        String[] items = smartSplit(json);
        for (String item : items) {
            String val = item.trim();
            if (val.startsWith("\"")) {
                list.add(val.substring(1, val.length() - 1));
            } else if ("true".equals(val)) {
                list.add(true);
            } else if ("false".equals(val)) {
                list.add(false);
            } else if (val.startsWith("{")) {
                list.add(parseJson(val));
            } else if (val.startsWith("[")) {
                list.add(parseJsonArray(val));
            } else {
                try { list.add(Double.parseDouble(val)); } catch (Exception e) { list.add(val); }
            }
        }
        return list;
    }

    static String[] smartSplit(String s) {
        List<String> parts = new ArrayList<>();
        int depth = 0, start = 0;
        boolean inStr = false;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' && (i == 0 || s.charAt(i - 1) != '\\')) inStr = !inStr;
            if (inStr) continue;
            if (c == '{' || c == '[') depth++;
            if (c == '}' || c == ']') depth--;
            if (c == ',' && depth == 0) {
                parts.add(s.substring(start, i));
                start = i + 1;
            }
        }
        parts.add(s.substring(start));
        return parts.toArray(new String[0]);
    }

    static String json(Object... kvs) {
        StringBuilder sb = new StringBuilder("{");
        for (int i = 0; i < kvs.length; i += 2) {
            if (i > 0) sb.append(",");
            sb.append("\"").append(kvs[i]).append("\":");
            Object v = kvs[i + 1];
            if (v instanceof Boolean) {
                sb.append(v);
            } else if (v instanceof String || v == null) {
                sb.append("\"").append(v).append("\"");
            } else {
                sb.append(v);
            }
        }
        sb.append("}");
        return sb.toString();
    }
}
