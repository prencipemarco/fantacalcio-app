import os
import sys
from supabase import create_client, Client

# --- CONFIGURATION ---
SUPABASE_URL = "https://gbxuhylqtrckycbwaukz.supabase.co"
SUPABASE_KEY = "sb_publishable_wZt6V-dtfoycNJT710n3fw_vTEAQtnB"

def get_supabase_client() -> Client:
    return create_client(SUPABASE_URL, SUPABASE_KEY)

def add_missing_teams():
    print("Connecting to Supabase...")
    supabase = get_supabase_client()
    
    missing_teams = ["Juventus", "Cremonese", "Cagliari", "Genoa"]
    
    for team_name in missing_teams:
        try:
            # Check if exists
            res = supabase.table('real_teams').select('id').eq('nome', team_name).execute()
            if res.data:
                print(f"Team {team_name} already exists.")
            else:
                # Insert
                print(f"Inserting {team_name}...")
                insert_res = supabase.table('real_teams').insert({'nome': team_name}).execute()
                print(f"Success: {team_name}")
                
        except Exception as e:
            print(f"Error processing {team_name}: {e}")

if __name__ == "__main__":
    add_missing_teams()
