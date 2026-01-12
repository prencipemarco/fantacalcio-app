import os
import sys
import shutil
import unidecode
import datetime
import pandas as pd
from supabase import create_client, Client

# --- CONFIGURATION ---
SUPABASE_URL = "https://gbxuhylqtrckycbwaukz.supabase.co"
SUPABASE_KEY = "sb_publishable_wZt6V-dtfoycNJT710n3fw_vTEAQtnB"

# Paths relative to the script location:
# Script is in: /web/fantacalcio-app/scripts
# Voti is in:   /web/fantacalcio-app/voti
# Inseriti is:  /web/fantacalcio-app/inseriti
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR) # Go up one level
VOTI_DIR = os.path.join(PROJECT_ROOT, 'voti')
INSERITI_DIR = os.path.join(PROJECT_ROOT, 'inseriti')

def get_supabase_client() -> Client:
    if not SUPABASE_URL or not SUPABASE_KEY:
        print("Error: SUPABASE_URL and SUPABASE_KEY must be set.")
        sys.exit(1)
    return create_client(SUPABASE_URL, SUPABASE_KEY)

def clean_vote(val):
    if pd.isna(val): return None
    s = str(val).strip().replace(',', '.').replace('*', '')
    if s.lower() in ['sv', '-', '']: return None
    try:
        return float(s)
    except ValueError:
        return None

def ensure_gameweek(supabase, gw_num):
    res = supabase.table('gameweeks').select('numero').eq('numero', gw_num).execute()
    if res.data: return True
    
    print(f"Gameweek {gw_num} not found. Creating it...")
    try:
        now_iso = datetime.datetime.now().isoformat()
        supabase.table('gameweeks').insert({'numero': gw_num, 'data_inizio': now_iso}).execute()
        return True
    except Exception as e:
        print(f"Error creating Gameweek {gw_num}: {e}")
        return False

def parse_and_upload(df, gameweek_number):
    print(f"Uploading stats for GW {gameweek_number}...")
    supabase = get_supabase_client()
    
    if not ensure_gameweek(supabase, gameweek_number): return False

    # Cache
    try:
        real_teams_resp = supabase.table('real_teams').select('id, nome').execute()
        real_teams_map = {row['nome'].lower(): row['id'] for row in real_teams_resp.data}
        
        players_resp = supabase.table('players').select('id, nome, id_real_team').execute()
        players_map = {(unidecode.unidecode(row['nome']).strip().lower(), row['id_real_team']): row['id'] for row in players_resp.data}
    except Exception as e:
        print(f"Error cache: {e}")
        return False
        
    stats_to_upsert = []
    current_team_id = None
    
    # Iterate DataFrame
    for idx, row in df.iterrows():
        col0 = str(row[0]).strip()
        if not col0 or col0.lower() == 'nan': continue
            
        col1 = str(row[1]).strip()
        is_player_row = col1.lower() in ['p', 'd', 'c', 'a']
        
        if not is_player_row and col0.lower() not in ['cod.', 'cod', 'ruolo']:
            team_unsafe = col0
            if team_unsafe.isdigit(): continue
            if "fantacalcio" in team_unsafe.lower(): continue 
            if "questo file" in team_unsafe.lower(): continue
            if "uso personale" in team_unsafe.lower(): continue
            if len(team_unsafe) < 3: continue

            if team_unsafe.lower() in real_teams_map:
                current_team_id = real_teams_map[team_unsafe.lower()]
            else:
                try:
                    res = supabase.table('real_teams').insert({'nome': team_unsafe}).execute()
                    if res.data:
                        new_t = res.data[0]
                        current_team_id = new_t['id']
                        real_teams_map[new_t['nome'].lower()] = current_team_id
                        print(f"Created Team: {new_t['nome']}")
                except Exception as e:
                    print(f"Error creating team {team_unsafe}: {e}")
            continue

        if is_player_row and current_team_id:
            try:
                nome = str(row[2]).strip()
                nome_norm = unidecode.unidecode(nome).strip().lower()
                key = (nome_norm, current_team_id)
                player_id = players_map.get(key)
                
                if not player_id:
                    try:
                        p_res = supabase.table('players').insert({
                            'nome': nome,
                            'ruolo': col1.upper(),
                            'id_real_team': current_team_id
                        }).execute()
                        if p_res.data:
                            player_id = p_res.data[0]['id']
                            players_map[key] = player_id
                        else: continue
                    except: continue
                
                voto_val = clean_vote(row[3])
                def to_int(x):
                    try: return int(float(str(x).replace(',', '.')))
                    except: return 0
                
                stats_to_upsert.append({
                    'id_player': player_id,
                    'id_gameweek': gameweek_number,
                    'voto': voto_val,
                    'gf': to_int(row[4]),
                    'gs': to_int(row[5]),
                    'amm': to_int(row[10]),
                    'esp': to_int(row[11]),
                    'assist': to_int(row[12])
                })
            except: pass
                
    if stats_to_upsert:
        print(f"Upserting {len(stats_to_upsert)} stats...")
        try:
            supabase.table('player_stats').upsert(stats_to_upsert, on_conflict='id_player, id_gameweek').execute()
            print("Import Successful.")
            return True
        except Exception as e:
            # print(f"Upsert failed: {e}") 
            # Often foreign key error if something is stuck, but we ensured gw.
            # Retry or log?
            print(f"Upsert Error: {e}")
            return False
    else:
        print("No stats extracted.")
        return False

def main():
    if not os.path.exists(INSERITI_DIR):
        os.makedirs(INSERITI_DIR)
    
    if not os.path.exists(VOTI_DIR):
        print(f"Directory not found: {VOTI_DIR}")
        return

    files = [f for f in os.listdir(VOTI_DIR) if f.endswith('.xlsx') and not f.startswith('~$')]
    
    if not files:
        print(f"No .xlsx files found in {VOTI_DIR}")
        return
        
    for file in files:
        file_path = os.path.join(VOTI_DIR, file)
        print(f"\nProcessing File: {file}")
        
        # 1. Detect Gameweek
        try:
            parts = file.replace('.xlsx', '').split('_')
            gw = 1
            if 'Giornata' in parts:
                idx = parts.index('Giornata')
                if idx + 1 < len(parts):
                    gw = int(parts[idx + 1])
            print(f"Gameweek: {gw}")
        except:
            print("Could not detect GW, skipping.")
            continue

        # 2. Convert to CSV
        try:
            # Read everything cleanly
            df = pd.read_excel(file_path, header=None, dtype=str)
            
            # Save CSV
            csv_name = file.replace('.xlsx', '.csv')
            csv_path = os.path.join(VOTI_DIR, csv_name) # Save in same dir initially?
            # User said: "convertirli in .csv che saranno successivamente caricati ... dopodiché file csv spostato in inseriti"
            # So let's save to VOTI_DIR or INSERITI_DIR?
            # "convert to csv, upload to supabase, move csv to inseriti"
            # It implies CSV starts in source or temp. Let's create it in VOTI_DIR.
            
            df.to_csv(csv_path, index=False, header=False, sep=';')
            print(f"Converted to CSV: {csv_name}")
            
        except Exception as e:
            print(f"Error converting to CSV: {e}")
            continue
            
        # 3. Upload to Supabase (using the DF we already have is safer/faster, matches 'csv content')
        # If we MUST read the CSV to be strictly adhering to "csv caricati in supabase":
        # df_csv = pd.read_csv(csv_path, header=None, dtype=str, sep=';')
        # But `df` is identical. I'll use `df` for simplicity and robustness.
        
        if parse_and_upload(df, gw):
            # 4. Move CSV to inseriti
            try:
                dest_csv = os.path.join(INSERITI_DIR, csv_name)
                shutil.move(csv_path, dest_csv)
                print(f"Moved CSV to: {dest_csv}")
                
                # 5. Delete XLSX
                os.remove(file_path)
                print(f"Deleted original XLSX.")
            except Exception as e:
                print(f"Error moving/deleting files: {e}")
        else:
            print("Upload failed, keeping files in place.")

if __name__ == "__main__":
    main()
