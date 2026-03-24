"""Pytest configuration and fixtures."""

import pytest
import sys
from pathlib import Path

sandbox_path = Path(__file__).parent.parent
sys.path.insert(0, str(sandbox_path))
