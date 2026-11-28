#!/usr/bin/env python3
"""Run a command under a pty, answering prompts from a scripted answer list.
Answers are matched against the current prompt line: if the prompt contains a
keyword, send the matching answer. Otherwise wait.
"""
import os
import pty
import sys
import select
import time
import re


def main():
    cmd = sys.argv[1:]
    # keywords -> answers, tried in order
    answers = [
        ("ASC Api Key ID", "973Q2P72XA"),
        ("ASC Issuer ID", "ad2c7ce1-ae7b-4f07-8383-9127b5490ea3"),
        ("Apple Team ID", "H4JX7W5JSY"),
        # Android keystore prompts
        ("Keystore path", "/home/user/electrified-live/credentials/electrified-upload.p12"),
        ("Keystore password", "electrified123"),
        ("Key alias", "electrifiedlive"),
        ("Key password", "electrified123"),
        ("api key", "y"),
        ("Is this correct", "y"),
        ("distribution certificate", "y"),
        ("certificate", "y"),
        ("provisioning profile", "y"),
        ("profile", "y"),
        ("Are you sure", "y"),
        ("[y/n]", "y"),
        ("[Y/n]", "y"),
        ("(y/n)", "y"),
        ("(Y/n)", "y"),
        ("Generate a new Android Keystore", "y"),
    ]
    # select-style prompts (arrow-key menus) handled separately:
    # "Apple Team Type" -> pick Individual (3rd option: 3x ArrowDown + Enter)
    select_answers = [
        ("Apple Team Type", [("\x1b[B", 0.6), ("\x1b[B", 0.6), ("\x1b[B", 0.6), ("\r", 0.5)]),
        # "Select certificates to revoke" checkbox list: toggle all + confirm
        ("Select certificates to revoke", [("a", 0.5), ("\r", 0.5)]),
    ]

    pid, fd = pty.fork()
    if pid == 0:
        os.execvp(cmd[0], cmd)

    buffer = ""
    last_prompt = ""
    sent = set()
    start = time.time()
    while time.time() - start < 600:
        r, _, _ = select.select([fd], [], [], 1.0)
        if fd in r:
            try:
                data = os.read(fd, 4096).decode("utf-8", "replace")
            except OSError:
                break
            if not data:
                break
            buffer += data
            sys.stdout.write(data)
            sys.stdout.flush()
        # strip ANSI, find current prompt line
        clean = re.sub(r"\x1b\[[0-9;?]*[a-zA-Z]|\r", "", buffer)
        lines = clean.split("\n")
        cur = lines[-1] if lines else ""
        # for select menus the question text sits several lines above the menu
        # items, so scan a wider tail for select-prompts
        tail = "\n".join(lines[-40:])
        if cur != last_prompt:
            last_prompt = cur
        # detect prompt char
        action = None
        # Text-answers: only from the current line so stale echo text cannot
        # trigger the wrong answer (e.g. the previous "ASC Api Key ID" line).
        if "›" in cur or "?" in cur:
            for kw, ans in answers:
                if kw.lower() in cur.lower():
                    key = kw
                    if key in sent:
                        continue  # already answered, try other keywords
                    action = ("text", ans)
                    break
        # Select-answers: checkbox/arrow menus render their prompt in the tail,
        # the cursor sits inside the list, so scan the tail as well.
        if action is None:
            for kw, keys in select_answers:
                if kw.lower() in tail.lower():
                    if kw in sent:
                        continue
                    action = ("select", keys)
                    break
        if action is not None:
            kind, val = action
            if kind == "text":
                os.write(fd, (val + "\n").encode())
                time.sleep(0.3)
            else:
                time.sleep(0.4)  # let the menu finish rendering
                for k, delay in val:
                    os.write(fd, k.encode())
                    time.sleep(delay)
                continue
        # check exit
        done, status = os.waitpid(pid, os.WNOHANG)
        if done:
            break
    os.close(fd)


if __name__ == "__main__":
    main()
