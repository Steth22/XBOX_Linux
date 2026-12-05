import re


def percentage(output):
    # Flatpak reports progress for each operation, including required runtimes.
    pattern = r'\b(?:Installing|Updating|Uninstalling)(?: (\d+)/(\d+))?[^\r\n]*?\s(100|[1-9]?\d)%'
    for match in reversed(list(re.finditer(pattern, output))):
        step, total, percent = (int(match[1] or 1), int(match[2] or 1), int(match[3]))
        if 1 <= step <= total:
            return ((step - 1) * 100 + percent) // total
    return None
