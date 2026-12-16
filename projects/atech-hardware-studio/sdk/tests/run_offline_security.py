"""Run local safety regressions without installing or opening a serial driver.

The release verifier uses the Python standard library. SDK import normally also
loads pyserial, unrelated to these tests. If unavailable, install an inert
import-only stub whose hardware entry points fail loudly. Existing PyYAML and
Pydantic are still real dependencies; neither downloads nor optional asset
parsers/compilers are enabled. This is not a hardware or full SDK acceptance run.
"""
import importlib.util
from pathlib import Path
import sys
import types
import unittest

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "src"))
if importlib.util.find_spec("serial") is None:
    def denied(*_args, **_kwargs):
        raise AssertionError("hardware access is forbidden in offline security regressions")
    serial = types.ModuleType("serial")
    serial.Serial = denied
    serial.SerialException = OSError
    serial.tools = types.ModuleType("serial.tools")
    serial.tools.list_ports = types.ModuleType("serial.tools.list_ports")
    serial.tools.list_ports.comports = denied
    sys.modules.update({"serial": serial, "serial.tools": serial.tools, "serial.tools.list_ports": serial.tools.list_ports})
    print("pyserial unavailable: using an inert import-only stub; hardware acceptance is not tested.", file=sys.stderr)

suite = unittest.defaultTestLoader.discover(str(root / "tests"), pattern="test_*.py")
raise SystemExit(not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful())
