import os
import pandas as pd
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)
INSERITI_DIR = os.path.join(PROJECT_ROOT, 'inseriti')

def scan_file():
    files = [f for f in os.listdir(INSERITI_DIR) if f.endswith('.csv') and not f.startswith('~$')]
    if not files:
        print("No CSV file found in inseriti.")
        return

    file_path = os.path.join(INSERITI_DIR, files[0])
    print(f"Scanning: {files[0]}")
    
    try:
        # CSV created with sep=';' and no header in previous step
        df = pd.read_csv(file_path, header=None, dtype=str, sep=';')
        
        print("\n--- POTENTIAL TEAMS (Col0 text, Col1 not Role) ---")
        for idx, row in df.iterrows():
            col0 = str(row[0]).strip()
            if not col0 or col0.lower() == 'nan': continue
            
            col1 = str(row[1]).strip()
            if col1.lower() in ['p', 'd', 'c', 'a', 'ruolo']: continue
            
            print(f"Row {idx}: {col0}")
            
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    scan_file()
