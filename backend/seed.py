# -*- coding: utf-8 -*-
"""
seed.py -- RestoFlow Database Seeder
====================================
WARNING: This script is for FRESH SETUP ONLY.
    It will ask for confirmation before wiping any existing data.
    
    To reset the DB from scratch: python seed.py --reset
    Normal run (safe, skips if data exists): python seed.py
"""

import sys
from app import app
from models import db, User, Category, Dish, Order, OrderItem, Ingredient, Recipe, RestaurantTable


def seed_database(force_reset=False):
    """
    Seeds the database with initial data.
    
    - If force_reset=True: drops ALL data and re-creates (destructive!)
    - If force_reset=False: only seeds if tables are completely empty (safe)
    """

    if force_reset:
        print("\n[WARNING] This will DELETE ALL existing data!")
        confirm = input("Type 'YES' to confirm full reset: ").strip()
        if confirm != 'YES':
            print("[CANCELLED] No data was changed.")
            return
        print("[DROPPING] Dropping all tables...")
        db.drop_all()
        db.create_all()
        print("[OK] Tables re-created.")
    else:
        # Safe mode -- only create tables if they don't exist
        db.create_all()
        # Check if already seeded
        if User.query.count() > 0:
            print("[--] Database already has data. Skipping seed.")
            print("     To force a full reset, run: python seed.py --reset")
            return

    print("[SEED] Seeding database...")

    # 1. Create Users
    users = [
        User(username='abdou',   password='abdou2026djilali', role='Manager',  name='Abdou'),
        User(username='cashier', password='123',              role='Cashier',  name='John Cashier'),
        User(username='chef',    password='123',              role='Chef',     name='Chef Pierre'),
    ]
    for u in users:
        db.session.add(u)

    # 2. Create Categories
    categories = {
        'Steak':  Category(name_en='Steak',  name_ar='\u0633\u062a\u064a\u0643',    name_fr='Steak'),
        'Salad':  Category(name_en='Salad',  name_ar='\u0633\u0644\u0637\u0629',    name_fr='Salade'),
        'Pizza':  Category(name_en='Pizza',  name_ar='\u0628\u064a\u062a\u0632\u0627',   name_fr='Pizza'),
        'Noodle': Category(name_en='Noodle', name_ar='\u0646\u0648\u062f\u0644\u0632',   name_fr='Nouilles'),
        'Fruits': Category(name_en='Fruits', name_ar='\u0641\u0648\u0627\u0643\u0647',   name_fr='Fruits'),
        'Drinks': Category(name_en='Drinks', name_ar='\u0645\u0634\u0631\u0648\u0628\u0627\u062a', name_fr='Boissons'),
        'Pasta':  Category(name_en='Pasta',  name_ar='\u0628\u0627\u0633\u062a\u0627',   name_fr='P\u00e2tes'),
    }
    for c in categories.values():
        db.session.add(c)
    db.session.commit()

    # 3. Create Dishes
    dishes = [
        Dish(name_en='Beef Steak',         name_ar='\u0633\u062a\u064a\u0643 \u0644\u062d\u0645 \u0628\u0642\u0631',           name_fr='Steak de B\u0153uf',          price=62.00, image_url='/images/beef_steak.png',        is_available=True, category_id=categories['Steak'].id),
        Dish(name_en='Fresh Garden Salad', name_ar='\u0633\u0644\u0637\u0629 \u0627\u0644\u062d\u062f\u064a\u0642\u0629 \u0627\u0644\u0637\u0627\u0632\u062c\u0629',   name_fr='Salade Verte du Jardin', price=24.99, image_url='/images/garden_salad.png',      is_available=True, category_id=categories['Salad'].id),
        Dish(name_en='Jalapeno Pizza 12"', name_ar='\u0628\u064a\u062a\u0632\u0627 \u0647\u0627\u0644\u0628\u064a\u0646\u0648 \u0661\u0662 \u0628\u0648\u0635\u0629',  name_fr='Pizza Jalapeno 12"',     price=28.00, image_url='/images/jalapeno_pizza.png',    is_available=True, category_id=categories['Pizza'].id),
        Dish(name_en='Chicken Chow Mein',  name_ar='\u062a\u0634\u0627\u0648 \u0645\u064a\u0646 \u062f\u062c\u0627\u062c',           name_fr='Chow Mein au Poulet',   price=22.00, image_url='/images/chicken_chow_mein.png', is_available=True, category_id=categories['Noodle'].id),
        Dish(name_en='Mix Fruits',         name_ar='\u0641\u0648\u0627\u0643\u0647 \u0645\u0634\u0643\u0644\u0629',             name_fr='Salade de Fruits Mixte',price=19.00, image_url='/images/mix_fruits.png',        is_available=True, category_id=categories['Fruits'].id),
    ]
    for d in dishes:
        db.session.add(d)
    db.session.commit()

    # 4. Create Ingredients (Raw Materials with Purchase Price in DZD)
    ingredients = {
        'potato':  Ingredient(name_en='Potato',         name_ar='\u0628\u0637\u0627\u0637\u0627',        name_fr='Pomme de Terre',  stock=150.0, unit='kg', min_threshold=20.0, purchase_price=70.0),
        'tomato':  Ingredient(name_en='Tomato',         name_ar='\u0637\u0645\u0627\u0637\u0645',        name_fr='Tomate',          stock=80.0,  unit='kg', min_threshold=15.0, purchase_price=100.0),
        'cheddar': Ingredient(name_en='Cheddar Cheese', name_ar='\u062c\u0628\u0646 \u0634\u064a\u062f\u0627\u0631',    name_fr='Fromage Cheddar', stock=25.0,  unit='kg', min_threshold=5.0,  purchase_price=1200.0),
        'flour':   Ingredient(name_en='Flour',          name_ar='\u062f\u0642\u064a\u0642 (\u0639\u062c\u064a\u0646\u0629)', name_fr='Farine (P\u00e2te)',   stock=200.0, unit='kg', min_threshold=30.0, purchase_price=80.0),
        'beef':    Ingredient(name_en='Beef Meat',      name_ar='\u0644\u062d\u0645 \u0628\u0642\u0631 \u0637\u0627\u0632\u062c', name_fr='Viande de B\u0153uf',  stock=45.0,  unit='kg', min_threshold=10.0, purchase_price=1800.0),
        'chicken': Ingredient(name_en='Chicken Breast', name_ar='\u0635\u062f\u0631 \u062f\u062c\u0627\u062c',     name_fr='Blanc de Poulet', stock=60.0,  unit='kg', min_threshold=12.0, purchase_price=650.0),
    }
    for ing in ingredients.values():
        db.session.add(ing)
    db.session.commit()

    # 5. Link Ingredients to Dishes (Recipes)
    recipes = [
        # Beef Steak recipe: 0.35kg Beef, 0.3kg Potato
        Recipe(dish_id=dishes[0].id, ingredient_id=ingredients['beef'].id,    quantity=0.35),
        Recipe(dish_id=dishes[0].id, ingredient_id=ingredients['potato'].id,  quantity=0.30),
        # Jalapeno Pizza: 0.25kg Flour, 0.1kg Tomato, 0.15kg Cheddar
        Recipe(dish_id=dishes[2].id, ingredient_id=ingredients['flour'].id,   quantity=0.25),
        Recipe(dish_id=dishes[2].id, ingredient_id=ingredients['tomato'].id,  quantity=0.10),
        Recipe(dish_id=dishes[2].id, ingredient_id=ingredients['cheddar'].id, quantity=0.15),
        # Chicken Chow Mein: 0.25kg Chicken, 0.1kg Tomato
        Recipe(dish_id=dishes[3].id, ingredient_id=ingredients['chicken'].id, quantity=0.25),
        Recipe(dish_id=dishes[3].id, ingredient_id=ingredients['tomato'].id,  quantity=0.10),
    ]
    for r in recipes:
        db.session.add(r)
    db.session.commit()

    # 6. Create Dining Tables (8 tables -- all Available for fresh start)
    tables = [
        RestaurantTable(table_number=1, capacity=4, status='Available'),
        RestaurantTable(table_number=2, capacity=2, status='Available'),
        RestaurantTable(table_number=3, capacity=6, status='Available'),
        RestaurantTable(table_number=4, capacity=4, status='Available'),
        RestaurantTable(table_number=5, capacity=2, status='Available'),
        RestaurantTable(table_number=6, capacity=8, status='Available'),
        RestaurantTable(table_number=7, capacity=4, status='Available'),
        RestaurantTable(table_number=8, capacity=4, status='Available'),
    ]
    for t in tables:
        db.session.add(t)
    db.session.commit()

    print("[OK] Database seeded successfully!")
    print("   Users       : {} (abdou / cashier / chef)".format(len(users)))
    print("   Categories  : {}".format(len(categories)))
    print("   Dishes      : {}".format(len(dishes)))
    print("   Ingredients : {}".format(len(ingredients)))
    print("   Recipes     : {} links".format(len(recipes)))
    print("   Tables      : {}".format(len(tables)))
    print("\nLogin credentials:")
    print("   Manager  -> username: abdou     | password: abdou2026djilali")
    print("   Cashier  -> username: cashier   | password: 123")
    print("   Chef     -> username: chef      | password: 123")


if __name__ == '__main__':
    force_reset = '--reset' in sys.argv
    with app.app_context():
        seed_database(force_reset=force_reset)
