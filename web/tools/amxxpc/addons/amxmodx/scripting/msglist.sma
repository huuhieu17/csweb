#include <amxmodx>
public plugin_init() {
    register_plugin("MsgList", "1.0", "x");
}
public plugin_cfg() {
    new name[64];
    for (new i = 1; i < 256; i++) {
        if (get_user_msgname(i, name, charsmax(name))) {
            server_print("[MSGLIST] %d=%s", i, name);
        }
    }
}
