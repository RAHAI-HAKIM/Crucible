"""Reports whether the frontend comparisons ran, so a skipped run is visible in the summary (Stage 6.1.1)."""

from .frontend import FRONTEND, REQUIRED


def pytest_terminal_summary(terminalreporter):
    skipped = [r for r in terminalreporter.stats.get("skipped", []) if "frontend not found" in str(r.longrepr)]
    state = f"SKIPPED ({len(skipped)} tests)" if skipped else "RAN"
    terminalreporter.write_line(
        f"frontend contract comparisons: {state}; CRUCIBLE_FRONTEND_DIR={FRONTEND}; "
        f"CRUCIBLE_REQUIRE_FRONTEND={'1' if REQUIRED else '0'}"
    )
