#!/usr/bin/env python3
"""
render_dot.py — Render Graphviz DOT files to PNG
=================================================
Wraps 'dot' command with a nice interface and fallback.
"""

import subprocess
import sys
import os
import argparse

def render_dot(dot_file, output_png, layout='dot', dpi=150):
    """Render a DOT file to PNG using Graphviz."""
    if not os.path.exists(dot_file):
        print(f"ERROR: DOT file not found: {dot_file}")
        return False

    cmd = [layout, '-Tpng', f'-Gdpi={dpi}', dot_file, '-o', output_png]
    print(f"Running: {' '.join(cmd)}")

    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        if result.returncode == 0:
            size = os.path.getsize(output_png) // 1024
            print(f"✓ Rendered: {output_png} ({size} KB)")
            return True
        else:
            print(f"ERROR: Graphviz failed:\n{result.stderr}")
            return False
    except FileNotFoundError:
        print("ERROR: 'dot' command not found.")
        print("Install Graphviz: sudo apt-get install graphviz")
        return False
    except subprocess.TimeoutExpired:
        print("ERROR: Graphviz timed out (graph may be too large).")
        return False

def main():
    parser = argparse.ArgumentParser(description='Render DOT files to PNG')
    parser.add_argument('dot_file', help='Input .dot file')
    parser.add_argument('-o', '--output', help='Output PNG file')
    parser.add_argument('--layout', default='dot',
                        choices=['dot', 'neato', 'fdp', 'circo', 'twopi', 'sfdp'],
                        help='Graphviz layout engine (default: dot)')
    parser.add_argument('--dpi', type=int, default=150,
                        help='Output DPI (default: 150)')
    args = parser.parse_args()

    if not args.output:
        args.output = args.dot_file.replace('.dot', '.png')

    success = render_dot(args.dot_file, args.output, args.layout, args.dpi)
    sys.exit(0 if success else 1)

if __name__ == '__main__':
    main()
