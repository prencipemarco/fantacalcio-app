import os
import sys
from supabase import create_client, Client

# --- CONFIGURATION ---
SUPABASE_URL = "https://gbxuhylqtrckycbwaukz.supabase.co"
SUPABASE_KEY = "sb_publishable_wZt6V-dtfoycNJT710n3fw_vTEAQtnB"

def get_supabase_client() -> Client:
    return create_client(SUPABASE_URL, SUPABASE_KEY)

def check_teams():
    print("Connecting to Supabase...")
    supabase = get_supabase_client()
    
    try:
        response = supabase.table('real_teams').select('id, nome').order('nome').execute()
        teams = response.data
        
        print(f"\nFound {len(teams)} teams in 'real_teams':")
        print("-" * 30)
        for team in teams:
            print(f"- {team['nome']}")
        print("-" * 30)
        
        if len(teams) == 20:
            print("✅ CORRECT: 20 Teams found.")
        else:
            print(f"⚠️ WARNING: Expected 20 teams, found {len(teams)}.")
            
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    check_teams()
