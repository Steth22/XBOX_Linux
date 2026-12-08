# Sourced by PS4 Multiboot while the native PS4 filesystem is mounted.
# An expansion always adds fully allocated blocks to the existing image.

urax_growth_disk() {
    case "$HDD_IMG" in
        home/uraxos-ps4.img|home/uraxos-[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]-ps4.img) return 0 ;;
    esac
    return 1
}

urax_growth_number() {
    case "$1" in ''|*[!0-9]*|0*) return 1 ;; esac
    [ "${#1}" -le 14 ]
}

urax_growth_request() {
    IFS=' ' read -r grow_version grow_token grow_base grow_target grow_extra < "$1" || return 1
    [ "$grow_version" = 1 ] && [ -z "$grow_extra" ] || return 1
    case "$grow_token" in ''|*[!0-9a-f]*) return 1 ;; esac
    [ "${#grow_token}" = 32 ] || return 1
    urax_growth_number "$grow_base" && urax_growth_number "$grow_target" || return 1
    [ "$grow_base" -ge 8589934592 ] && [ "$grow_target" -gt "$grow_base" ] &&
        [ "$((grow_base % 4096))" = 0 ] && [ "$(((grow_target - grow_base) % 1073741824))" = 0 ]
}

urax_growth_free_kb() {
    grow_available=$(df -k /ps4hdd | awk 'NR==2{print $4}')
    case "$grow_available" in ''|*[!0-9]*) return 1 ;; esac
    [ "${#grow_available}" -le 13 ] || return 1
    echo "$grow_available"
}

urax_growth_ext4_fits_base() (
    [ "$(od -An -tx2 -j 1080 -N 2 "$grow_image" | tr -d ' \n')" = ef53 ] || exit 1
    grow_lo=$(od -An -tu4 -j 1028 -N 4 "$grow_image" | tr -d ' \n')
    grow_hi=$(od -An -tu4 -j 1360 -N 4 "$grow_image" | tr -d ' \n')
    grow_shift=$(od -An -tu4 -j 1048 -N 4 "$grow_image" | tr -d ' \n')
    for grow_value in "$grow_lo" "$grow_hi" "$grow_shift"; do
        case "$grow_value" in ''|*[!0-9]*) exit 1 ;; esac
    done
    [ "$grow_hi" -le 16 ] && [ "$grow_shift" -le 6 ] || exit 1
    [ "$(((grow_lo + grow_hi * 4294967296) * (1024 << grow_shift)))" -le "$grow_base" ]
)

urax_growth_map() {
    blockmap "$grow_image" /dev/mapper/ps4hdd > /run/urax-growth.table 2> /run/urax-growth.error
}

urax_growth_rollback() {
    urax_growth_ext4_fits_base && truncate -s "$grow_base" "$grow_image" && sync && urax_growth_map
}

urax_growth_append() {
    # Keep the framebuffer renderer off the data path. Write directly to the
    # image in large blocks and let the UI sample its size independently.
    (
        grow_batch=$((grow_need / 4194304))
        grow_tail=$(((grow_need % 4194304) / 4096))
        if [ "$grow_batch" -gt 0 ]; then
            dd if=/dev/zero bs=4194304 count="$grow_batch" 2>"${URAX_GROWTH_LOG:-/dev/kmsg}" || exit 1
        fi
        if [ "$grow_tail" -gt 0 ]; then
            dd if=/dev/zero bs=4096 count="$grow_tail" 2>"${URAX_GROWTH_LOG:-/dev/kmsg}" || exit 1
        fi
    ) >> "$grow_image" &
    grow_writer=$!
    # The PS4 kernel's UFS driver zeroes every new block synchronously, so this is
    # disk-bound (~5 MB/s). Show GB done, speed and time left so it never looks stuck.
    grow_start=$(cut -d. -f1 /proc/uptime)
    grow_first=$(stat -c %s "$grow_image") || grow_first=$grow_base
    grow_total_gb=$(((grow_target - grow_base) / 1073741824))
    while kill -0 "$grow_writer" 2>/dev/null; do
        grow_written=$(stat -c %s "$grow_image") || break
        grow_percent=$(((grow_written - grow_base) * 100 / (grow_target - grow_base)))
        [ "$grow_percent" -lt 100 ] || grow_percent=99
        grow_done_mb=$(((grow_written - grow_base) / 1048576))
        grow_secs=$(($(cut -d. -f1 /proc/uptime) - grow_start))
        grow_note="$((grow_done_mb / 1024)).$(((grow_done_mb % 1024) * 10 / 1024)) of $grow_total_gb GB"
        if [ "$grow_secs" -ge 20 ]; then
            grow_rate=$(((grow_written - grow_first) / grow_secs))
            if [ "$grow_rate" -gt 0 ]; then
                grow_left=$(((grow_target - grow_written) / grow_rate / 60))
                grow_note="$grow_note - $((grow_rate / 1048576)) MB/s - about $((grow_left / 60))h $((grow_left % 60))m left"
            fi
        fi
        ui_step "$grow_percent" "Adding storage: $grow_note"
        sleep 5
    done
    wait "$grow_writer"
}

urax_growth_apply() {
    grow_size=$(stat -c %s "$grow_image") || return 1
    [ "$grow_size" -ge "$grow_base" ] && [ "$grow_size" -le "$grow_target" ] || return 1
    # A full, mappable image may be retried after an interruption at commit.
    if [ "$grow_size" = "$grow_target" ] && urax_growth_map; then
        grow_result=ready
    else
        urax_growth_ext4_fits_base || return 1
        if [ "$((grow_size % 4096))" != 0 ] || ! urax_growth_map; then
            urax_growth_rollback || return 1
            grow_size=$grow_base
        fi
        grow_need=$((grow_target - grow_size))
        grow_free=$(urax_growth_free_kb) || return 1
        if [ "$((grow_free - HDD_KEEP_FREE_MB * 1024))" -lt "$(((grow_need + 1023) / 1024))" ]; then
            urax_growth_rollback || return 1
            grow_result=space
        else
            msg "hdd: allocating $((grow_need / 1048576)) MB for UraxOS"
            if urax_growth_append; then
                grow_written_ok=1
            else
                grow_written_ok=0
            fi
            ui_busy "Verifying added storage..."
            sync
            if [ "$grow_written_ok" = 1 ] && [ "$(stat -c %s "$grow_image")" = "$grow_target" ] && urax_growth_map; then
                grow_result=ready
            else
                ui_busy_end
                urax_growth_rollback || return 1
                grow_result=write
            fi
            ui_busy_end
        fi
    fi
    rm -f "$grow_journal" && sync
}

urax_growth_probe() {
    mkdir -p /run/urax-growth-probe
    scan_stop
    umount /ps4hdd || return 1
    if dmsetup --noudevsync create urax-growth-probe < /run/urax-growth.table; then
        if mount -t ext4 -o ro,noload /dev/mapper/urax-growth-probe /run/urax-growth-probe; then
            grow_request=/run/urax-growth-probe/var/lib/urax/storage-growth/request
            if [ -f "$grow_request" ] && [ ! -L "$grow_request" ] && [ "$(stat -c %u "$grow_request")" = 0 ]; then
                cp "$grow_request" /run/urax-growth.request || rm -f /run/urax-growth.request
            fi
            umount /run/urax-growth-probe || return 1
        fi
        dmsetup --noudevsync remove urax-growth-probe || return 1
    fi
    mount -t ufs -o ro,ufstype=ufs2 /dev/mapper/ps4hdd /ps4hdd
}

urax_growth_prepare_steps() {
    grow_result= grow_token= grow_limit=
    urax_growth_disk || return 0
    grow_image=/ps4hdd/$HDD_IMG
    grow_journal=$grow_image.urax-grow
    rm -f /run/urax-growth.request
    # Other distributions and uninstalled images keep their original boot path.
    [ "$(od -An -tx2 -j 1080 -N 2 "$grow_image" | tr -d ' \n')" = ef53 ] || return 0
    if [ -f "$grow_journal" ]; then
        urax_growth_request "$grow_journal" || return 1
        mount -o remount,rw /ps4hdd || return 1
        urax_growth_apply || return 1
        mount -o remount,ro /ps4hdd || return 1
    elif urax_growth_map; then
        urax_growth_probe || return 1
        if [ -f /run/urax-growth.request ] && urax_growth_request /run/urax-growth.request; then
            grow_size=$(stat -c %s "$grow_image") || return 1
            if [ "$grow_size" = "$grow_target" ]; then
                grow_result=ready
            elif [ "$grow_size" != "$grow_base" ]; then
                grow_result=changed
            else
                grow_free=$(urax_growth_free_kb) || return 1
                if [ "$((grow_free - HDD_KEEP_FREE_MB * 1024))" -lt "$(((grow_target - grow_base) / 1024))" ]; then
                    grow_result=space
                elif ! mount -o remount,rw /ps4hdd; then
                    grow_result=write
                else
                    cp /run/urax-growth.request "$grow_journal.tmp" && mv "$grow_journal.tmp" "$grow_journal" && sync || return 1
                    urax_growth_apply || return 1
                    mount -o remount,ro /ps4hdd || return 1
                fi
            fi
        fi
    fi
    grow_free=$(urax_growth_free_kb) || return 0
    grow_limit=$(((grow_free - HDD_KEEP_FREE_MB * 1024) / 1048576))
    [ "$grow_limit" -ge 0 ] || grow_limit=0
}

urax_growth_publish() {
    [ -n "$grow_limit" ] || return 0
    grow_state=/newroot/var/lib/urax/storage-growth
    mkdir -p "$grow_state" || return 1
    printf '1 %s %s\n' "$(cat /proc/sys/kernel/random/boot_id)" "$grow_limit" > "$grow_state/loader.new" &&
        mv "$grow_state/loader.new" "$grow_state/loader" || return 1
    if [ -n "$grow_result" ]; then
        printf '%s %s\n' "$grow_token" "$grow_result" > "$grow_state/loader-result.new" &&
            mv "$grow_state/loader-result.new" "$grow_state/loader-result" || return 1
    fi
    sync
}

urax_launch_splash() {
    [ "$(cat /newroot/etc/uraxos/platform 2>/dev/null)" = ps4 ] || return 1
    grow_conf=/newroot/etc/systemd/system.conf.d
    if mkdir -p "$grow_conf"; then
        printf '[Manager]\nShowStatus=no\n' > "$grow_conf/80-uraxos-console.conf.new" &&
            mv "$grow_conf/80-uraxos-console.conf.new" "$grow_conf/80-uraxos-console.conf"
    fi
    [ -x /bin/fbui ] && fbui msg "${UI_IMG:--}" "Launching..." 2>/dev/null
}

urax_growth_prepare() {
    # Trace every step; on failure save the trace on the PS4 drive (readable over FTP)
    # and keep booting UraxOS at its current size instead of stopping at an error screen.
    set -x
    urax_growth_prepare_steps 2>/run/urax-growth.trace
    grow_rc=$?
    set +x
    [ "$grow_rc" = 0 ] && return 0
    if mount -o remount,rw /ps4hdd 2>/dev/null; then
        mkdir -p /ps4hdd/data/linux/boot
        { date; echo "rc=$grow_rc"; tail -n 80 /run/urax-growth.trace; } > /ps4hdd/data/linux/boot/urax-growth.log
        sync
        mount -o remount,ro /ps4hdd
    fi
    grow_result= grow_limit=
    msg "hdd: storage expansion skipped, see /data/linux/boot/urax-growth.log"
    urax_growth_map
}
