#!/usr/bin/env python3
"""Generate scaling comparison plots"""
import argparse
import csv
import sys

try:
    import matplotlib.pyplot as plt
    import numpy as np
    HAS_MATPLOTLIB = True
except ImportError:
    HAS_MATPLOTLIB = False
    print("⚠️  matplotlib not available - install with: pip install matplotlib numpy")


def generate_plots(csv_path, output_dir):
    """Generate scaling comparison plots"""
    if not HAS_MATPLOTLIB:
        print("Skipping plot generation - matplotlib not available")
        return
    
    # Read CSV
    nodes = []
    p95_latency = []
    throughput = []
    error_rate = []
    
    with open(csv_path, 'r') as f:
        reader = csv.DictReader(f)
        for row in reader:
            nodes.append(int(row['nodes']))
            p95_latency.append(float(row['p95_latency_ms']))
            throughput.append(float(row['throughput_rps']))
            error_rate.append(float(row['error_rate']))
    
    # Create plots
    fig, axes = plt.subplots(2, 2, figsize=(12, 10))
    
    # P95 Latency
    axes[0, 0].plot(nodes, p95_latency, marker='o')
    axes[0, 0].set_xlabel('Number of Nodes')
    axes[0, 0].set_ylabel('P95 Latency (ms)')
    axes[0, 0].set_title('P95 Latency vs Node Count')
    axes[0, 0].grid(True)
    
    # Throughput
    axes[0, 1].plot(nodes, throughput, marker='o', color='green')
    axes[0, 1].set_xlabel('Number of Nodes')
    axes[0, 1].set_ylabel('Throughput (req/s)')
    axes[0, 1].set_title('Throughput vs Node Count')
    axes[0, 1].grid(True)
    
    # Error Rate
    axes[1, 0].plot(nodes, error_rate, marker='o', color='red')
    axes[1, 0].set_xlabel('Number of Nodes')
    axes[1, 0].set_ylabel('Error Rate')
    axes[1, 0].set_title('Error Rate vs Node Count')
    axes[1, 0].grid(True)
    
    # Combined
    ax2 = axes[1, 1]
    ax2_twin = ax2.twinx()
    line1 = ax2.plot(nodes, p95_latency, 'b-o', label='P95 Latency')
    line2 = ax2_twin.plot(nodes, throughput, 'g-s', label='Throughput')
    ax2.set_xlabel('Number of Nodes')
    ax2.set_ylabel('P95 Latency (ms)', color='b')
    ax2_twin.set_ylabel('Throughput (req/s)', color='g')
    ax2.set_title('Combined Metrics')
    ax2.grid(True)
    
    # Combine legends
    lines = line1 + line2
    labels = [l.get_label() for l in lines]
    ax2.legend(lines, labels, loc='upper left')
    
    plt.tight_layout()
    plt.savefig(f"{output_dir}/scaling_comparison.png", dpi=150)
    print(f"✅ Plot saved: {output_dir}/scaling_comparison.png")


def main():
    parser = argparse.ArgumentParser(description="Generate scaling comparison plots")
    parser.add_argument("--csv", required=True, help="Input CSV file")
    parser.add_argument("--output", required=True, help="Output directory")
    args = parser.parse_args()
    
    generate_plots(args.csv, args.output)
    return 0


if __name__ == "__main__":
    sys.exit(main())

